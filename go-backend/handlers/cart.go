package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"kloset-backend/middleware"
	"kloset-backend/utils"
)

// =====================================================
// ADD TO CART
// POST /api/cart/add
// =====================================================

func AddToCart(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			utils.WriteJSON(w, http.StatusMethodNotAllowed, map[string]interface{}{
				"success": false,
				"message": "Method not allowed",
			})
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			utils.WriteJSON(w, http.StatusUnauthorized, map[string]interface{}{
				"success":        false,
				"login_required": true,
				"message":        "Please login first.",
			})
			return
		}

		var input struct {
			ProductID int64 `json:"product_id"`
		}

		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			utils.WriteJSON(w, http.StatusBadRequest, map[string]interface{}{
				"success": false,
				"message": "Invalid request.",
			})
			return
		}

		if input.ProductID <= 0 {
			utils.WriteJSON(w, http.StatusBadRequest, map[string]interface{}{
				"success": false,
				"message": "Invalid product.",
			})
			return
		}

		// ---------------------------------------------
		// Check product
		// ---------------------------------------------

		var status string
		var sellerID int64

		err := db.QueryRow(`
			SELECT status, seller_id
			FROM products
			WHERE product_id = ?
		`, input.ProductID).Scan(&status, &sellerID)

		if err == sql.ErrNoRows {
			utils.WriteJSON(w, http.StatusNotFound, map[string]interface{}{
				"success": false,
				"message": "Product not found.",
			})
			return
		}

		if err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to check product.",
			})
			return
		}

		// ---------------------------------------------
		// Prevent seller from adding own product
		// ---------------------------------------------

		if user.UserID == sellerID {
			utils.WriteJSON(w, http.StatusBadRequest, map[string]interface{}{
				"success": false,
				"message": "You cannot add your own product to cart.",
			})
			return
		}

		// ---------------------------------------------
		// Check product availability
		// ---------------------------------------------

		if status != "available" {
			utils.WriteJSON(w, http.StatusBadRequest, map[string]interface{}{
				"success": false,
				"message": "This product is no longer available.",
			})
			return
		}

		// ---------------------------------------------
		// Check if already in cart
		// ---------------------------------------------

		var count int

		err = db.QueryRow(`
			SELECT COUNT(*)
			FROM cart
			WHERE buyer_id = ?
			AND product_id = ?
		`, user.UserID, input.ProductID).Scan(&count)

		if err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to check cart.",
			})
			return
		}

		if count > 0 {
			utils.WriteJSON(w, http.StatusConflict, map[string]interface{}{
				"success": false,
				"message": "This product is already in your cart.",
			})
			return
		}

		// ---------------------------------------------
		// Add to cart
		// ---------------------------------------------

		_, err = db.Exec(`
			INSERT INTO cart (buyer_id, product_id, quantity)
			VALUES (?, ?, 1)
		`, user.UserID, input.ProductID)

		if err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to add product to cart.",
			})
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true,
			"message": "Product added to cart.",
		})
	}
}

// =====================================================
// GET CART
// GET /api/cart
// =====================================================

func GetCart(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			utils.WriteJSON(w, http.StatusMethodNotAllowed, map[string]interface{}{
				"success": false,
				"message": "Method not allowed",
			})
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			utils.WriteJSON(w, http.StatusUnauthorized, map[string]interface{}{
				"success":        false,
				"login_required": true,
				"message":        "Please login first.",
			})
			return
		}

		rows, err := db.Query(`
			SELECT
				c.cart_id,
				c.product_id,
				c.quantity,
				p.product_name,
				p.price,
				p.image,
				p.category,
				p.size,
				p.condition_status,
				p.seller_id,
				p.status
			FROM cart c
			INNER JOIN products p
				ON c.product_id = p.product_id
			WHERE c.buyer_id = ?
			ORDER BY c.cart_id DESC
		`, user.UserID)

		if err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to load cart.",
			})
			return
		}

		defer rows.Close()

		items := []map[string]interface{}{}

		for rows.Next() {

			var (
				cartID      int64
				productID   int64
				quantity    int
				productName string
				price       float64
				image       sql.NullString
				category    string
				size        string
				condition   string
				sellerID    int64
				status      string
			)

			err := rows.Scan(
				&cartID,
				&productID,
				&quantity,
				&productName,
				&price,
				&image,
				&category,
				&size,
				&condition,
				&sellerID,
				&status,
			)

			if err != nil {
				utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
					"success": false,
					"message": "Unable to read cart items.",
				})
				return
			}

			imageURL := ""

			if image.Valid {
				imageURL = image.String
			}

			items = append(items, map[string]interface{}{
				"cart_id":          cartID,
				"product_id":       productID,
				"quantity":         quantity,
				"product_name":     productName,
				"price":            price,
				"image":            imageURL,
				"category":         category,
				"size":             size,
				"condition_status": condition,
				"seller_id":        sellerID,
				"status":           status,
			})
		}

		if err := rows.Err(); err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to load cart.",
			})
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true,
			"items":   items,
		})
	}
}

// =====================================================
// REMOVE FROM CART
// DELETE /api/cart/remove
// =====================================================

func RemoveCartItem(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodDelete && r.Method != http.MethodPost {
			utils.WriteJSON(w, http.StatusMethodNotAllowed, map[string]interface{}{
				"success": false,
				"message": "Method not allowed",
			})
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			utils.WriteJSON(w, http.StatusUnauthorized, map[string]interface{}{
				"success":        false,
				"login_required": true,
				"message":        "Please login first.",
			})
			return
		}

		var input struct {
			CartID    int64 `json:"cart_id"`
			ProductID int64 `json:"product_id"`
		}

		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			utils.WriteJSON(w, http.StatusBadRequest, map[string]interface{}{
				"success": false,
				"message": "Invalid request.",
			})
			return
		}

		var result sql.Result
		var err error

		// ---------------------------------------------
		// Remove using cart_id
		// ---------------------------------------------

		if input.CartID > 0 {

			result, err = db.Exec(`
				DELETE FROM cart
				WHERE cart_id = ?
				AND buyer_id = ?
			`, input.CartID, user.UserID)

		} else if input.ProductID > 0 {

			// -----------------------------------------
			// Remove using product_id
			// -----------------------------------------

			result, err = db.Exec(`
				DELETE FROM cart
				WHERE product_id = ?
				AND buyer_id = ?
			`, input.ProductID, user.UserID)

		} else {

			utils.WriteJSON(w, http.StatusBadRequest, map[string]interface{}{
				"success": false,
				"message": "Cart item is required.",
			})
			return
		}

		if err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to remove item from cart.",
			})
			return
		}

		affected, err := result.RowsAffected()

		if err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]interface{}{
				"success": false,
				"message": "Unable to verify cart update.",
			})
			return
		}

		if affected == 0 {
			utils.WriteJSON(w, http.StatusNotFound, map[string]interface{}{
				"success": false,
				"message": "Cart item not found.",
			})
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true,
			"message": "Item removed from cart.",
		})
	}
}
