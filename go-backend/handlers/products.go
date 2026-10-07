package handlers

import (
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"errors"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"kloset-backend/config"
	"kloset-backend/middleware"
	"kloset-backend/models"
	"kloset-backend/utils"
)

// ---------------------------------------------------------------------------
// Image upload settings
// ---------------------------------------------------------------------------

// Allowed image formats.
var allowedImageTypes = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/webp": true,
}

// Maximum size of one image.
const maxImageSize = 5 * 1024 * 1024 // 5 MB

// KLOSET allows 1 required image + up to 2 optional images.
const maxImagesPerProduct = 3
const minImagesPerProduct = 1

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

// uniqueFileName generates a random product image filename.
func uniqueFileName(ext string) string {
	b := make([]byte, 8)

	if _, err := rand.Read(b); err != nil {
		b = []byte(time.Now().Format("150405000000000"))
	}

	return "product_" + base64.RawURLEncoding.EncodeToString(b) + "." + ext
}

// saveImage validates and saves an uploaded image.
func saveImage(fh *multipart.FileHeader, uploadDir string) (string, error) {

	// Check file size.
	if fh.Size > maxImageSize {
		return "", errors.New("Each image must be less than 5 MB.")
	}

	src, err := fh.Open()
	if err != nil {
		return "", errors.New("One of the images could not be uploaded.")
	}
	defer src.Close()

	// Read the first bytes to detect the real content type.
	buf := make([]byte, 512)

	n, err := src.Read(buf)
	if err != nil && err != io.EOF {
		return "", errors.New("Unable to read the image.")
	}

	contentType := http.DetectContentType(buf[:n])

	if !allowedImageTypes[contentType] {
		return "", errors.New("Only JPG, PNG and WebP images are allowed.")
	}

	// Reset the file pointer.
	// This is important because the first 512 bytes were already read.
	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return "", errors.New("Unable to process the image.")
	}

	// Determine file extension.
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(fh.Filename), "."))

	if ext == "jfif" {
		ext = "jpg"
	}

	// If extension is invalid, use detected content type.
	if ext != "jpg" &&
		ext != "jpeg" &&
		ext != "png" &&
		ext != "webp" {

		switch contentType {
		case "image/jpeg":
			ext = "jpg"
		case "image/png":
			ext = "png"
		case "image/webp":
			ext = "webp"
		default:
			return "", errors.New("Unsupported image format.")
		}
	}

	// Make sure upload directory exists.
	if err := os.MkdirAll(uploadDir, 0777); err != nil {
		return "", errors.New("Unable to create upload folder.")
	}

	name := uniqueFileName(ext)

	fullPath := filepath.Join(uploadDir, name)

	dst, err := os.Create(fullPath)
	if err != nil {
		return "", errors.New("Failed to upload one of the images.")
	}
	defer dst.Close()

	// Copy the COMPLETE file from the beginning.
	if _, err := io.Copy(dst, src); err != nil {
		os.Remove(fullPath)
		return "", errors.New("Failed to upload one of the images.")
	}

	return name, nil
}

// Delete uploaded files.
func deleteFiles(paths ...string) {
	for _, p := range paths {
		if p == "" {
			continue
		}

		if err := os.Remove(p); err != nil {
			if !os.IsNotExist(err) {
				log.Println("cleanup file:", err)
			}
		}
	}
}

// Delete files by filename.
func deleteFilesOf(dir string, names []string) {
	for _, name := range names {
		if name != "" {
			deleteFiles(filepath.Join(dir, name))
		}
	}
}

// ---------------------------------------------------------------------------
// KLOSET Plus
// ---------------------------------------------------------------------------

func isPlusSeller(u *models.User) bool {

	if u.SubscriptionStatus != "active" {
		return false
	}

	if u.SubscriptionEnd == nil || *u.SubscriptionEnd == "" {
		return false
	}

	today := time.Now().Format("2006-01-02")

	return *u.SubscriptionEnd >= today
}

// ---------------------------------------------------------------------------
// GET /api/products
// Public marketplace listing
// ---------------------------------------------------------------------------

func ListProducts(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		rows, err := db.Query(`
			SELECT
				p.product_id,
				p.seller_id,
				p.product_name,
				p.description,
				p.category,
				p.size,
				p.condition_status,
				p.price,
				p.image,
				p.status,
				p.created_at,
				p.is_boosted,
				p.boost_start,
				p.boost_end,
				COALESCE(u.name, '') AS seller_name
			FROM products p
			INNER JOIN users u
				ON p.seller_id = u.user_id
			WHERE p.status = 'available'
			ORDER BY
				(p.is_boosted = 1 AND p.boost_end >= NOW()) DESC,
				p.created_at DESC
		`)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load products.",
				err,
			)
			return
		}

		defer rows.Close()

		products, err := collectProducts(rows)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load products.",
				err,
			)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":  true,
			"products": products,
		})
	}
}

// ---------------------------------------------------------------------------
// GET /api/product-details?id=
// ---------------------------------------------------------------------------

func ProductDetails(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		idStr := r.URL.Query().Get("id")

		if idStr == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Product ID is required.",
			)
			return
		}

		productID, err := strconv.ParseInt(idStr, 10, 64)

		if err != nil || productID <= 0 {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid product ID.",
			)
			return
		}

		row := db.QueryRow(`
			SELECT
				p.product_id,
				p.seller_id,
				p.product_name,
				p.description,
				p.category,
				p.size,
				p.condition_status,
				p.price,
				p.image,
				p.status,
				p.created_at,
				p.is_boosted,
				p.boost_start,
				p.boost_end,
				COALESCE(u.name, '') AS seller_name
			FROM products p
			INNER JOIN users u
				ON p.seller_id = u.user_id
			WHERE p.product_id = ?
		`, productID)

		pr := &productRow{}

		if err := pr.scan(row); err != nil {

			if errors.Is(err, sql.ErrNoRows) {
				utils.Error(
					w,
					http.StatusNotFound,
					"Product not found.",
				)
				return
			}

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load product.",
				err,
			)
			return
		}

		pr.finish()

		product := pr.product

		// Get all product images.
		imageRows, err := db.Query(`
			SELECT
				image_id,
				image,
				is_primary
			FROM product_images
			WHERE product_id = ?
			ORDER BY is_primary DESC, image_id ASC
		`, productID)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load product images.",
				err,
			)
			return
		}

		defer imageRows.Close()

		images := []models.ProductImage{}

		for imageRows.Next() {

			var img models.ProductImage

			if err := imageRows.Scan(
				&img.ImageID,
				&img.Image,
				&img.IsPrimary,
			); err != nil {

				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to load product images.",
					err,
				)
				return
			}

			images = append(images, img)
		}

		// Backward compatibility for older products.
		if len(images) == 0 && product.Image != "" {

			images = append(
				images,
				models.ProductImage{
					ImageID:   0,
					Image:     product.Image,
					IsPrimary: 1,
				},
			)
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true,
			"product": product,
			"images":  images,
		})
	}
}

// ---------------------------------------------------------------------------
// POST /api/products/add
// Seller adds a product
//
// 1 image required
// Maximum 3 images
// ---------------------------------------------------------------------------

func AddProduct(db *sql.DB, cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		seller := middleware.CurrentUser(r)

		if seller == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please log in as a seller.",
			)
			return
		}

		sellerID := seller.UserID

		// ---------------------------------------------------------------
		// KLOSET Plus check
		// ---------------------------------------------------------------

		plus := isPlusSeller(seller)

		// Count active listings.
		var productCount int

		if err := db.QueryRow(
			`
			SELECT COUNT(*)
			FROM products
			WHERE seller_id = ?
			AND status = 'available'
			`,
			sellerID,
		).Scan(&productCount); err != nil {

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to check product limit.",
				err,
			)
			return
		}

		// Free sellers: maximum 5 active listings.
		if !plus && productCount >= 5 {

			utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
				"success":       false,
				"limit_reached": true,
				"message":       "You have reached the 5-product limit. Upgrade to KLOSET Plus to list more products.",
			})

			return
		}

		// ---------------------------------------------------------------
		// Parse multipart form
		// ---------------------------------------------------------------

		if err := r.ParseMultipartForm(32 << 20); err != nil {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid form data.",
			)
			return
		}

		productName := strings.TrimSpace(
			r.FormValue("product_name"),
		)

		description := strings.TrimSpace(
			r.FormValue("description"),
		)

		category := strings.TrimSpace(
			r.FormValue("category"),
		)

		size := strings.TrimSpace(
			r.FormValue("size"),
		)

		conditionStatus := strings.TrimSpace(
			r.FormValue("condition_status"),
		)

		priceStr := strings.TrimSpace(
			r.FormValue("price"),
		)

		// ---------------------------------------------------------------
		// Validate product fields
		// ---------------------------------------------------------------

		if productName == "" ||
			description == "" ||
			category == "" ||
			size == "" ||
			conditionStatus == "" ||
			priceStr == "" {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Please fill in all required fields.",
			)
			return
		}

		price, err := strconv.ParseFloat(priceStr, 64)

		if err != nil || price <= 0 {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Please enter a valid price.",
			)
			return
		}

		// ---------------------------------------------------------------
		// Get uploaded images
		// ---------------------------------------------------------------

		files := r.MultipartForm.File["images"]

		// React may send images[].
		if len(files) == 0 {
			files = r.MultipartForm.File["images[]"]
		}

		// One image is required.
		if len(files) < minImagesPerProduct {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Please upload at least 1 product image.",
			)
			return
		}

		// Maximum 3 images.
		if len(files) > maxImagesPerProduct {

			utils.Error(
				w,
				http.StatusBadRequest,
				"You can upload a maximum of 3 images.",
			)
			return
		}

		// ---------------------------------------------------------------
		// Save images
		// ---------------------------------------------------------------

		savedNames := []string{}

		for _, fh := range files {

			name, err := saveImage(
				fh,
				cfg.UploadDir,
			)

			if err != nil {

				deleteFilesOf(
					cfg.UploadDir,
					savedNames,
				)

				utils.Error(
					w,
					http.StatusBadRequest,
					err.Error(),
				)

				return
			}

			savedNames = append(
				savedNames,
				name,
			)
		}

		// First image is the main image.
		primaryImage := savedNames[0]

		// ---------------------------------------------------------------
		// Database transaction
		// ---------------------------------------------------------------

		tx, err := db.Begin()

		if err != nil {

			deleteFilesOf(
				cfg.UploadDir,
				savedNames,
			)

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to save product.",
				err,
			)

			return
		}

		// Insert main product.
		res, err := tx.Exec(`
			INSERT INTO products
				(
					seller_id,
					product_name,
					description,
					category,
					size,
					condition_status,
					price,
					image,
					status
				)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available')
		`,
			sellerID,
			productName,
			description,
			category,
			size,
			conditionStatus,
			price,
			primaryImage,
		)

		if err != nil {

			tx.Rollback()

			deleteFilesOf(
				cfg.UploadDir,
				savedNames,
			)

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to save product.",
				err,
			)

			return
		}

		productID, err := res.LastInsertId()

		if err != nil {

			tx.Rollback()

			deleteFilesOf(
				cfg.UploadDir,
				savedNames,
			)

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to create product.",
				err,
			)

			return
		}

		// ---------------------------------------------------------------
		// Insert images
		// ---------------------------------------------------------------

		for i, name := range savedNames {

			isPrimary := 0

			if i == 0 {
				isPrimary = 1
			}

			_, err := tx.Exec(
				`
				INSERT INTO product_images
					(product_id, image, is_primary)
				VALUES (?, ?, ?)
				`,
				productID,
				name,
				isPrimary,
			)

			if err != nil {

				tx.Rollback()

				deleteFilesOf(
					cfg.UploadDir,
					savedNames,
				)

				utils.Error(
					w,
					http.StatusInternalServerError,
					"Failed to save product images.",
					err,
				)

				return
			}
		}

		// ---------------------------------------------------------------
		// Commit
		// ---------------------------------------------------------------

		if err := tx.Commit(); err != nil {

			deleteFilesOf(
				cfg.UploadDir,
				savedNames,
			)

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to save product.",
				err,
			)

			return
		}

		// ---------------------------------------------------------------
		// Response
		// ---------------------------------------------------------------

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":       true,
			"message":       "Product listed successfully!",
			"product_id":    productID,
			"primary_image": primaryImage,
			"image_count":   len(savedNames),
			"is_plus":       plus,
			"product_count": productCount + 1,
		})
	}
}

// ---------------------------------------------------------------------------
// POST /api/products/update
// Seller updates one of their products
// ---------------------------------------------------------------------------

func UpdateProduct(db *sql.DB, cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		seller := middleware.CurrentUser(r)

		if seller == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please log in as a seller.",
			)
			return
		}

		if err := r.ParseMultipartForm(32 << 20); err != nil {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid form data.",
			)
			return
		}

		productIDStr := strings.TrimSpace(
			r.FormValue("product_id"),
		)

		productName := strings.TrimSpace(
			r.FormValue("product_name"),
		)

		description := strings.TrimSpace(
			r.FormValue("description"),
		)

		category := strings.TrimSpace(
			r.FormValue("category"),
		)

		size := strings.TrimSpace(
			r.FormValue("size"),
		)

		conditionStatus := strings.TrimSpace(
			r.FormValue("condition_status"),
		)

		priceStr := strings.TrimSpace(
			r.FormValue("price"),
		)

		if productIDStr == "" ||
			productName == "" ||
			description == "" ||
			category == "" ||
			size == "" ||
			conditionStatus == "" ||
			priceStr == "" {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Please fill in all required fields.",
			)
			return
		}

		productID, err := strconv.ParseInt(
			productIDStr,
			10,
			64,
		)

		if err != nil || productID <= 0 {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid product.",
			)
			return
		}

		price, err := strconv.ParseFloat(
			priceStr,
			64,
		)

		if err != nil || price <= 0 {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Please enter a valid price.",
			)
			return
		}

		// ---------------------------------------------------------------
		// Verify ownership
		// ---------------------------------------------------------------

		var oldImage string

		err = db.QueryRow(
			`
			SELECT image
			FROM products
			WHERE product_id = ?
			AND seller_id = ?
			`,
			productID,
			seller.UserID,
		).Scan(&oldImage)

		if err != nil {

			if errors.Is(err, sql.ErrNoRows) {
				utils.Error(
					w,
					http.StatusNotFound,
					"Product not found or access denied.",
				)
				return
			}

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to update product.",
				err,
			)
			return
		}

		newImage := oldImage

		// ---------------------------------------------------------------
		// Optional new image
		// ---------------------------------------------------------------

		if uploads, ok := r.MultipartForm.File["image"]; ok &&
			len(uploads) > 0 {

			name, err := saveImage(
				uploads[0],
				cfg.UploadDir,
			)

			if err != nil {

				utils.Error(
					w,
					http.StatusBadRequest,
					err.Error(),
				)
				return
			}

			newImage = name
		}

		// ---------------------------------------------------------------
		// Update database
		// ---------------------------------------------------------------

		_, err = db.Exec(`
			UPDATE products
			SET
				product_name = ?,
				description = ?,
				category = ?,
				size = ?,
				condition_status = ?,
				price = ?,
				image = ?
			WHERE product_id = ?
			AND seller_id = ?
		`,
			productName,
			description,
			category,
			size,
			conditionStatus,
			price,
			newImage,
			productID,
			seller.UserID,
		)

		if err != nil {

			// If a new image was saved but DB update failed,
			// remove the new file.
			if newImage != oldImage {
				deleteFiles(
					filepath.Join(cfg.UploadDir, newImage),
				)
			}

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to update product.",
				err,
			)
			return
		}

		// ---------------------------------------------------------------
		// Update primary product image
		// ---------------------------------------------------------------

		_, err = db.Exec(
			`
			UPDATE product_images
			SET image = ?
			WHERE product_id = ?
			AND is_primary = 1
			`,
			newImage,
			productID,
		)

		if err != nil {
			log.Println(
				"update primary product_image:",
				err,
			)
		}

		// Delete old file only after successful DB update.
		if newImage != oldImage &&
			oldImage != "" {

			deleteFiles(
				filepath.Join(
					cfg.UploadDir,
					oldImage,
				),
			)
		}

		utils.Success(
			w,
			http.StatusOK,
			"Product updated successfully!",
		)
	}
}

// ---------------------------------------------------------------------------
// DELETE /api/products/delete?id=
// ---------------------------------------------------------------------------

func DeleteProduct(db *sql.DB, cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodDelete &&
			r.Method != http.MethodGet {

			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		seller := middleware.CurrentUser(r)

		if seller == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please log in as a seller.",
			)
			return
		}

		idStr := r.URL.Query().Get("id")

		productID, err := strconv.ParseInt(
			idStr,
			10,
			64,
		)

		if err != nil || productID <= 0 {

			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid product.",
			)
			return
		}

		// ---------------------------------------------------------------
		// Verify ownership
		// ---------------------------------------------------------------

		var image string

		err = db.QueryRow(
			`
			SELECT image
			FROM products
			WHERE product_id = ?
			AND seller_id = ?
			`,
			productID,
			seller.UserID,
		).Scan(&image)

		if err != nil {

			if errors.Is(err, sql.ErrNoRows) {
				utils.Error(
					w,
					http.StatusNotFound,
					"Product not found or you do not have permission to delete it.",
				)
				return
			}

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to delete product.",
				err,
			)
			return
		}

		// ---------------------------------------------------------------
		// Collect all product image files
		// ---------------------------------------------------------------

		imageRows, err := db.Query(
			"SELECT image FROM product_images WHERE product_id = ?",
			productID,
		)

		filesToDelete := []string{}
		seen := map[string]bool{}

		addFile := func(name string) {

			if name == "" || seen[name] {
				return
			}

			seen[name] = true

			filesToDelete = append(
				filesToDelete,
				filepath.Join(
					cfg.UploadDir,
					name,
				),
			)
		}

		if err == nil {

			for imageRows.Next() {

				var name string

				if err := imageRows.Scan(&name); err == nil {
					addFile(name)
				}
			}

			imageRows.Close()

		} else {
			log.Println(
				"collect product_images:",
				err,
			)
		}

		addFile(image)

		// ---------------------------------------------------------------
		// Delete product
		// ---------------------------------------------------------------

		_, err = db.Exec(
			`
			DELETE FROM products
			WHERE product_id = ?
			AND seller_id = ?
			`,
			productID,
			seller.UserID,
		)

		if err != nil {

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Failed to delete product.",
				err,
			)
			return
		}

		// Delete image files.
		deleteFiles(filesToDelete...)

		utils.Success(
			w,
			http.StatusOK,
			"Product deleted successfully!",
		)
	}
}

// ---------------------------------------------------------------------------
// GET /api/my-products
// ---------------------------------------------------------------------------

func MyProducts(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		seller := middleware.CurrentUser(r)

		if seller == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please log in as a seller.",
			)
			return
		}

		rows, err := db.Query(`
			SELECT
				product_id,
				seller_id,
				product_name,
				description,
				category,
				size,
				condition_status,
				price,
				image,
				status,
				created_at,
				is_boosted,
				boost_start,
				boost_end
			FROM products
			WHERE seller_id = ?
			ORDER BY product_id DESC
		`,
			seller.UserID,
		)

		if err != nil {

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load your products.",
				err,
			)
			return
		}

		defer rows.Close()

		products := []*models.Product{}

		for rows.Next() {

			p := &models.Product{}

			var boostStart sql.NullString
			var boostEnd sql.NullString

			if err := rows.Scan(
				&p.ProductID,
				&p.SellerID,
				&p.ProductName,
				&p.Description,
				&p.Category,
				&p.Size,
				&p.ConditionStatus,
				&p.Price,
				&p.Image,
				&p.Status,
				&p.CreatedAt,
				&p.IsBoosted,
				&boostStart,
				&boostEnd,
			); err != nil {

				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to load your products.",
					err,
				)
				return
			}

			if boostStart.Valid {
				p.BoostStart = &boostStart.String
			}

			if boostEnd.Valid {
				p.BoostEnd = &boostEnd.String
			}

			products = append(
				products,
				p,
			)
		}

		if err := rows.Err(); err != nil {

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load your products.",
				err,
			)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":  true,
			"products": products,
		})
	}
}

// ---------------------------------------------------------------------------
// Shared product helpers
// ---------------------------------------------------------------------------

type productRow struct {
	product    models.Product
	boostStart sql.NullString
	boostEnd   sql.NullString
}

func (pr *productRow) scan(
	sc interface {
		Scan(...interface{}) error
	},
) error {

	return sc.Scan(
		&pr.product.ProductID,
		&pr.product.SellerID,
		&pr.product.ProductName,
		&pr.product.Description,
		&pr.product.Category,
		&pr.product.Size,
		&pr.product.ConditionStatus,
		&pr.product.Price,
		&pr.product.Image,
		&pr.product.Status,
		&pr.product.CreatedAt,
		&pr.product.IsBoosted,
		&pr.boostStart,
		&pr.boostEnd,
		&pr.product.SellerName,
	)
}

func (pr *productRow) finish() {

	if pr.boostStart.Valid {
		pr.product.BoostStart = &pr.boostStart.String
	}

	if pr.boostEnd.Valid {
		pr.product.BoostEnd = &pr.boostEnd.String
	}
}

func collectProducts(
	rows *sql.Rows,
) ([]*models.Product, error) {

	products := []*models.Product{}

	for rows.Next() {

		pr := &productRow{}

		if err := pr.scan(rows); err != nil {
			return nil, err
		}

		pr.finish()

		products = append(
			products,
			&pr.product,
		)
	}

	return products, rows.Err()
}
