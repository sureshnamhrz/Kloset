package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"kloset-backend/middleware"
	"kloset-backend/utils"
)

func requireMethod(w http.ResponseWriter, r *http.Request, method string) bool {
	if r.Method != method {
		utils.Error(w, http.StatusMethodNotAllowed, "Invalid request method.")
		return false
	}
	return true
}

// queryMaps returns rows as JSON-ready maps keyed by column name.
func queryMaps(db *sql.DB, query string, args ...interface{}) ([]map[string]interface{}, error) {
	rows, err := db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	cols, err := rows.Columns()
	if err != nil {
		return nil, err
	}

	out := []map[string]interface{}{}
	for rows.Next() {
		values := make([]interface{}, len(cols))
		pointers := make([]interface{}, len(cols))
		for i := range values {
			pointers[i] = &values[i]
		}
		if err := rows.Scan(pointers...); err != nil {
			return nil, err
		}
		row := map[string]interface{}{}
		for i, name := range cols {
			switch v := values[i].(type) {
			case []byte:
				row[name] = string(v)
			case time.Time:
				row[name] = v.Format(time.RFC3339)
			default:
				row[name] = v
			}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// GET/POST /api/account - view and edit your own profile, change password.
func Account(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := middleware.CurrentUser(r)

		if r.Method == http.MethodGet {
			rows, err := queryMaps(db, `SELECT name, email, phone, role, location, bio FROM users WHERE user_id = ?`, user.UserID)
			if err != nil || len(rows) == 0 {
				utils.Error(w, http.StatusInternalServerError, "Unable to load your profile.", err)
				return
			}
			utils.WriteJSON(w, http.StatusOK, map[string]interface{}{"success": true, "account": rows[0]})
			return
		}
		if !requireMethod(w, r, http.MethodPost) {
			return
		}

		var body struct {
			Name            string `json:"name"`
			Phone           string `json:"phone"`
			Location        string `json:"location"`
			Bio             string `json:"bio"`
			CurrentPassword string `json:"current_password"`
			NewPassword     string `json:"new_password"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil {
			utils.Error(w, http.StatusBadRequest, "Invalid request.")
			return
		}

		name, phone := strings.TrimSpace(body.Name), strings.TrimSpace(body.Phone)
		location, bio := strings.TrimSpace(body.Location), strings.TrimSpace(body.Bio)

		if !nameRegex.MatchString(name) {
			utils.Error(w, http.StatusBadRequest, "Name can only contain letters and spaces.")
			return
		}
		if (phone != "" || user.Role != "admin") && !phoneRegex.MatchString(phone) {
			utils.Error(w, http.StatusBadRequest, "Phone number must start with 9 and contain exactly 10 digits.")
			return
		}
		if len(location) > 100 || len(bio) > 500 {
			utils.Error(w, http.StatusBadRequest, "Location or bio is too long.")
			return
		}
		var taken int
		if phone != "" {
			if err := db.QueryRow(`SELECT COUNT(*) FROM users WHERE phone = ? AND user_id <> ?`, phone, user.UserID).Scan(&taken); err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to save your profile.", err)
				return
			}
		}
		if taken > 0 {
			utils.Error(w, http.StatusConflict, "That phone number is already registered.")
			return
		}

		hash := user.Password
		if body.NewPassword != "" {
			if len(body.NewPassword) < 8 {
				utils.Error(w, http.StatusBadRequest, "New password must be at least 8 characters.")
				return
			}
			if bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(body.CurrentPassword)) != nil {
				utils.Error(w, http.StatusBadRequest, "Current password is incorrect.")
				return
			}
			h, err := bcrypt.GenerateFromPassword([]byte(body.NewPassword), bcrypt.DefaultCost)
			if err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to change password.", err)
				return
			}
			hash = string(h)
		}

		if _, err := db.Exec(`UPDATE users SET name = ?, phone = ?, location = ?, bio = ?, password = ? WHERE user_id = ?`,
			name, phone, location, bio, hash, user.UserID); err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to save your profile.", err)
			return
		}
		utils.Success(w, http.StatusOK, "Profile saved.")
	}
}

// GET /api/shop?id=  - a seller's public profile, listings and reviews.
func Shop(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodGet) {
			return
		}
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)

		sellers, err := queryMaps(db, `SELECT user_id, name, location, bio, created_at FROM users
			WHERE user_id = ? AND role = 'seller' AND account_status = 'active'`, id)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to load this shop.", err)
			return
		}
		if len(sellers) == 0 {
			utils.Error(w, http.StatusNotFound, "Shop not found.")
			return
		}

		products, err := queryMaps(db, `SELECT product_id, product_name, price, image, size, condition_status
			FROM products WHERE seller_id = ? AND status = 'available' ORDER BY product_id DESC`, id)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to load this shop.", err)
			return
		}
		reviews, err := queryMaps(db, `SELECT r.rating, r.comment, r.created_at, u.name AS buyer_name
			FROM reviews r INNER JOIN users u ON u.user_id = r.buyer_id
			WHERE r.seller_id = ? ORDER BY r.review_id DESC`, id)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to load this shop.", err)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true, "seller": sellers[0], "products": products, "reviews": reviews,
		})
	}
}

// POST /api/reviews  {order_item_id, rating, comment} - after delivery only.
func AddReview(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodPost) {
			return
		}
		buyer := middleware.CurrentUser(r)

		var body struct {
			OrderItemID int64  `json:"order_item_id"`
			Rating      int    `json:"rating"`
			Comment     string `json:"comment"`
		}
		comment := ""
		if json.NewDecoder(r.Body).Decode(&body) == nil {
			comment = strings.TrimSpace(body.Comment)
		}
		if body.Rating < 1 || body.Rating > 5 || len(comment) > 500 {
			utils.Error(w, http.StatusBadRequest, "Choose a rating from 1 to 5 (comment up to 500 characters).")
			return
		}

		var sellerID int64
		if err := db.QueryRow(`SELECT oi.seller_id FROM order_items oi
			INNER JOIN orders o ON o.order_id = oi.order_id
			WHERE oi.order_item_id = ? AND o.buyer_id = ? AND oi.fulfil_status = 'delivered'`,
			body.OrderItemID, buyer.UserID).Scan(&sellerID); err != nil {
			utils.Error(w, http.StatusBadRequest, "You can review an item once it has been delivered.")
			return
		}
		if _, err := db.Exec(`INSERT INTO reviews (order_item_id, buyer_id, seller_id, rating, comment) VALUES (?, ?, ?, ?, ?)`,
			body.OrderItemID, buyer.UserID, sellerID, body.Rating, comment); err != nil {
			utils.Error(w, http.StatusConflict, "You have already reviewed this item.", err)
			return
		}
		utils.Success(w, http.StatusOK, "Thanks for your review.")
	}
}

// POST /api/reports  {product_id, reason} - flag a listing for the admin.
func ReportListing(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodPost) {
			return
		}
		user := middleware.CurrentUser(r)

		var body struct {
			ProductID int64  `json:"product_id"`
			Reason    string `json:"reason"`
		}
		reason := ""
		if json.NewDecoder(r.Body).Decode(&body) == nil {
			reason = strings.TrimSpace(body.Reason)
		}
		if reason == "" || len(reason) > 500 {
			utils.Error(w, http.StatusBadRequest, "Please give a reason (up to 500 characters).")
			return
		}

		var found int64
		if err := db.QueryRow(`SELECT product_id FROM products WHERE product_id = ?`, body.ProductID).Scan(&found); err != nil {
			utils.Error(w, http.StatusNotFound, "Product not found.")
			return
		}
		if _, err := db.Exec(`INSERT INTO reports (reporter_id, product_id, reason) VALUES (?, ?, ?)`,
			user.UserID, body.ProductID, reason); err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to send report.", err)
			return
		}
		utils.Success(w, http.StatusOK, "Report sent to the KLOSET team.")
	}
}
