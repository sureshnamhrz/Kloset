package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"

	"kloset-backend/middleware"
	"kloset-backend/utils"
)

// ---------------------------------------------------------------------------
// POST /api/subscribe — seller activates KLOSET Plus (1 month / NPR 500)
// ---------------------------------------------------------------------------

func Subscribe(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			utils.Error(w, http.StatusMethodNotAllowed, "Only POST requests are allowed.")
			return
		}

		seller := middleware.CurrentUser(r)

		now := time.Now()
		subscriptionStart := now.Format("2006-01-02")
		subscriptionEnd := now.AddDate(0, 1, 0).Format("2006-01-02")
		const price = 500

		_, err := db.Exec(`
			UPDATE users
			SET
				subscription_status = 'active',
				subscription_plan = 'plus',
				subscription_start = ?,
				subscription_end = ?
			WHERE user_id = ? AND role = 'seller'
		`, subscriptionStart, subscriptionEnd, seller.UserID)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to activate KLOSET Plus.", err)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":            true,
			"message":            "KLOSET Plus activated successfully! 🎉",
			"plan":               "KLOSET Plus",
			"price":              price,
			"subscription_start": subscriptionStart,
			"subscription_end":   subscriptionEnd,
		})
	}
}

// ---------------------------------------------------------------------------
// POST /api/products/boost — seller boosts their product for 7 days
// ---------------------------------------------------------------------------

func BoostProduct(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			utils.Error(w, http.StatusMethodNotAllowed, "Only POST requests are allowed.")
			return
		}

		seller := middleware.CurrentUser(r)

		var body struct {
			ProductID int64 `json:"product_id"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			utils.Error(w, http.StatusBadRequest, "Invalid product.")
			return
		}

		if body.ProductID <= 0 {
			utils.Error(w, http.StatusBadRequest, "Invalid product.")
			return
		}

		if !isPlusSeller(seller) {
			utils.Error(w, http.StatusForbidden, "Boosting is a KLOSET Plus feature.")
			return
		}

		var found int64
		err := db.QueryRow(
			"SELECT product_id FROM products WHERE product_id = ? AND seller_id = ?",
			body.ProductID, seller.UserID,
		).Scan(&found)
		if err != nil {
			if err == sql.ErrNoRows {
				utils.Error(w, http.StatusNotFound, "Product not found or access denied.")
				return
			}
			utils.Error(w, http.StatusInternalServerError, "Unable to boost product.", err)
			return
		}

		now := time.Now()
		boostStart := now.Format("2006-01-02 15:04:05")
		boostEnd := now.AddDate(0, 0, 7).Format("2006-01-02 15:04:05")

		_, err = db.Exec(`
			UPDATE products
			SET is_boosted = 1, boost_start = ?, boost_end = ?
			WHERE product_id = ? AND seller_id = ?
		`, boostStart, boostEnd, body.ProductID, seller.UserID)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to boost product.", err)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":     true,
			"message":     "Product boosted successfully! 🚀",
			"boost_start": boostStart,
			"boost_end":   boostEnd,
		})
	}
}
