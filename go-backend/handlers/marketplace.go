package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"

	"kloset-backend/middleware"
	"kloset-backend/utils"
)

type followRequest struct {
	SellerID int64 `json:"seller_id"`
}

type offerRequest struct {
	ProductID  int64   `json:"product_id"`
	OfferPrice float64 `json:"offer_price"`
}

type offerActionRequest struct {
	OfferID      int64   `json:"offer_id"`
	Action       string  `json:"action"`
	CounterPrice float64 `json:"counter_price"`
}

// POST /api/sellers/follow
// DELETE /api/sellers/follow
func FollowSeller(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := middleware.CurrentUser(r)

		if user == nil || user.Role != "buyer" {
			utils.Error(w, http.StatusForbidden, "Only buyers can follow sellers.")
			return
		}

		var req followRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.SellerID <= 0 {
			utils.Error(w, http.StatusBadRequest, "Invalid seller.")
			return
		}

		if r.Method == http.MethodPost {
			var role string
			err := db.QueryRow(
				"SELECT role FROM users WHERE user_id = ? AND account_status = 'active'",
				req.SellerID,
			).Scan(&role)

			if err != nil || role != "seller" {
				utils.Error(w, http.StatusNotFound, "Seller not found.")
				return
			}

			_, err = db.Exec(
				`INSERT IGNORE INTO seller_followers (buyer_id, seller_id)
				 VALUES (?, ?)`,
				user.UserID, req.SellerID,
			)
			if err != nil {
				utils.Error(w, http.StatusInternalServerError, "Could not follow seller.", err)
				return
			}

			utils.Success(w, http.StatusOK, "Seller followed successfully.")
			return
		}

		if r.Method == http.MethodDelete {
			_, err := db.Exec(
				"DELETE FROM seller_followers WHERE buyer_id = ? AND seller_id = ?",
				user.UserID, req.SellerID,
			)
			if err != nil {
				utils.Error(w, http.StatusInternalServerError, "Could not unfollow seller.", err)
				return
			}

			utils.Success(w, http.StatusOK, "Seller unfollowed.")
			return
		}

		utils.Error(w, http.StatusMethodNotAllowed, "Invalid request method.")
	}
}

// GET /api/sellers/follow-status?seller_id=1
func SellerFollowStatus(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := middleware.CurrentUser(r)

		if user == nil {
			utils.Error(w, http.StatusUnauthorized, "Please log in.")
			return
		}

		sellerID, err := strconv.ParseInt(r.URL.Query().Get("seller_id"), 10, 64)
		if err != nil || sellerID <= 0 {
			utils.Error(w, http.StatusBadRequest, "Invalid seller.")
			return
		}

		var followers int
		var following bool

		err = db.QueryRow(
			"SELECT COUNT(*) FROM seller_followers WHERE seller_id = ?",
			sellerID,
		).Scan(&followers)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Could not load followers.", err)
			return
		}

		err = db.QueryRow(
			"SELECT EXISTS(SELECT 1 FROM seller_followers WHERE buyer_id = ? AND seller_id = ?)",
			user.UserID, sellerID,
		).Scan(&following)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Could not load follow status.", err)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":   true,
			"followers": followers,
			"following": following,
		})
	}
}

// POST /api/offers
func CreateOffer(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := middleware.CurrentUser(r)

		if user == nil || user.Role != "buyer" {
			utils.Error(w, http.StatusForbidden, "Only buyers can make offers.")
			return
		}

		if r.Method != http.MethodPost {
			utils.Error(w, http.StatusMethodNotAllowed, "Invalid request method.")
			return
		}

		var req offerRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil ||
			req.ProductID <= 0 || req.OfferPrice <= 0 {
			utils.Error(w, http.StatusBadRequest, "Enter a valid offer.")
			return
		}

		var sellerID int64
		var status string

		err := db.QueryRow(
			"SELECT seller_id, status FROM products WHERE product_id = ?",
			req.ProductID,
		).Scan(&sellerID, &status)

		if err != nil || status != "available" {
			utils.Error(w, http.StatusNotFound, "This product is no longer available.")
			return
		}

		if sellerID == user.UserID {
			utils.Error(w, http.StatusBadRequest, "You cannot make an offer on your own product.")
			return
		}

		_, err = db.Exec(
			`INSERT INTO product_offers
			 (product_id, buyer_id, seller_id, offer_price, status)
			 VALUES (?, ?, ?, ?, 'pending')`,
			req.ProductID, user.UserID, sellerID, req.OfferPrice,
		)

		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Could not submit offer.", err)
			return
		}

		utils.Success(w, http.StatusCreated, "Your offer has been sent to the seller.")
	}
}

// GET /api/offers
// Buyers see their offers; sellers see offers on their products.
func ListOffers(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := middleware.CurrentUser(r)
		if user == nil {
			utils.Error(w, http.StatusUnauthorized, "Please log in.")
			return
		}

		var query string

		switch user.Role {
		case "buyer":
			query = `SELECT o.offer_id, o.product_id, o.offer_price,
				o.counter_price, o.status, o.created_at,
				p.product_name, u.name AS other_name
				FROM product_offers o
				JOIN products p ON p.product_id = o.product_id
				JOIN users u ON u.user_id = o.seller_id
				WHERE o.buyer_id = ?
				ORDER BY o.created_at DESC`
		case "seller":
			query = `SELECT o.offer_id, o.product_id, o.offer_price,
				o.counter_price, o.status, o.created_at,
				p.product_name, u.name AS other_name
				FROM product_offers o
				JOIN products p ON p.product_id = o.product_id
				JOIN users u ON u.user_id = o.buyer_id
				WHERE o.seller_id = ?
				ORDER BY o.created_at DESC`
		default:
			utils.Error(w, http.StatusForbidden, "Not allowed.")
			return
		}

		rows, err := db.Query(query, user.UserID)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Could not load offers.", err)
			return
		}
		defer rows.Close()

		offers := []map[string]interface{}{}

		for rows.Next() {
			var id, productID int64
			var offerPrice float64
			var counterPrice sql.NullFloat64
			var status, productName, otherName string
			var createdAt interface{}

			if err := rows.Scan(
				&id, &productID, &offerPrice, &counterPrice,
				&status, &createdAt, &productName, &otherName,
			); err != nil {
				utils.Error(w, http.StatusInternalServerError, "Could not read offers.", err)
				return
			}

			var counter interface{}
			if counterPrice.Valid {
				counter = counterPrice.Float64
			}

			offers = append(offers, map[string]interface{}{
				"offer_id":      id,
				"product_id":    productID,
				"offer_price":   offerPrice,
				"counter_price": counter,
				"status":        status,
				"created_at":    createdAt,
				"product_name":  productName,
				"other_name":    otherName,
			})
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true,
			"offers":  offers,
		})
	}
}

// POST /api/offers/action
func UpdateOffer(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := middleware.CurrentUser(r)

		if user == nil || user.Role != "seller" {
			utils.Error(w, http.StatusForbidden, "Only sellers can respond to offers.")
			return
		}

		if r.Method != http.MethodPost {
			utils.Error(w, http.StatusMethodNotAllowed, "Invalid request method.")
			return
		}

		var req offerActionRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.OfferID <= 0 {
			utils.Error(w, http.StatusBadRequest, "Invalid offer.")
			return
		}

		var status string
		err := db.QueryRow(
			"SELECT status FROM product_offers WHERE offer_id = ? AND seller_id = ?",
			req.OfferID, user.UserID,
		).Scan(&status)

		if err != nil {
			utils.Error(w, http.StatusNotFound, "Offer not found.")
			return
		}

		if status != "pending" {
			utils.Error(w, http.StatusConflict, "This offer has already been answered.")
			return
		}

		switch req.Action {
		case "accept", "reject":
			_, err = db.Exec(
				"UPDATE product_offers SET status = ? WHERE offer_id = ? AND seller_id = ? AND status = 'pending'",
				req.Action, req.OfferID, user.UserID,
			)

		case "counter":
			if req.CounterPrice <= 0 {
				utils.Error(w, http.StatusBadRequest, "Enter a valid counteroffer.")
				return
			}
			_, err = db.Exec(
				`UPDATE product_offers
				 SET counter_price = ?, status = 'countered'
				 WHERE offer_id = ? AND seller_id = ? AND status = 'pending'`,
				req.CounterPrice, req.OfferID, user.UserID,
			)

		default:
			utils.Error(w, http.StatusBadRequest, "Invalid offer action.")
			return
		}

		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Could not update offer.", err)
			return
		}

		utils.Success(w, http.StatusOK, "Offer response saved.")
	}
}
