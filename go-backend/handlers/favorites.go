package handlers

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"

	"kloset-backend/middleware"
	"kloset-backend/models"
	"kloset-backend/utils"
)

// ---------------------------------------------------------------------------
// GET/POST /api/favorites — buyer's favorites
//   GET  → list the buyer's favorite products
//   POST { "product_id": n } → toggle favorite (add/remove)
// ---------------------------------------------------------------------------

func Favorites(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		buyer := middleware.CurrentUser(r)

		switch r.Method {
		case http.MethodGet:
			GetFavorites(w, r, db, buyer.UserID)
		case http.MethodPost:
			ToggleFavorite(w, r, db, buyer.UserID)
		default:
			utils.Error(w, http.StatusMethodNotAllowed, "Invalid request method.")
		}
	}
}

func GetFavorites(w http.ResponseWriter, r *http.Request, db *sql.DB, buyerID int64) {
	rows, err := db.Query(`
		SELECT
			p.product_id, p.seller_id, p.product_name, p.description, p.category,
			p.size, p.condition_status, p.price, p.image, p.status, p.created_at,
			p.is_boosted, p.boost_start, p.boost_end, u.name AS seller_name, p.brand, p.location
		FROM favorites f
		INNER JOIN products p ON f.product_id = p.product_id
		INNER JOIN users u ON p.seller_id = u.user_id
		WHERE f.buyer_id = ?
		ORDER BY f.created_at DESC
	`, buyerID)
	if err != nil {
		utils.Error(w, http.StatusInternalServerError, "Unable to load favorites.", err)
		return
	}
	defer rows.Close()

	favorites := []*models.Product{}
	for rows.Next() {
		pr := &productRow{}
		if err := pr.scan(rows); err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to load favorites.", err)
			return
		}
		pr.finish()
		favorites = append(favorites, &pr.product)
	}

	utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
		"success":   true,
		"favorites": favorites,
	})
}

func ToggleFavorite(w http.ResponseWriter, r *http.Request, db *sql.DB, buyerID int64) {
	var body struct {
		ProductID int64 `json:"product_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.ProductID <= 0 {
		utils.Error(w, http.StatusBadRequest, "Invalid product.")
		return
	}

	var exists int64
	err := db.QueryRow(
		"SELECT product_id FROM products WHERE product_id = ?",
		body.ProductID,
	).Scan(&exists)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			utils.Error(w, http.StatusNotFound, "Product not found.")
			return
		}
		utils.Error(w, http.StatusInternalServerError, "Unable to update favorites.", err)
		return
	}

	var favID int64
	err = db.QueryRow(`
		SELECT favorite_id FROM favorites
		WHERE buyer_id = ? AND product_id = ?
	`, buyerID, body.ProductID).Scan(&favID)
	if err == nil {
		// Already favorited → remove it
		_, err = db.Exec(
			"DELETE FROM favorites WHERE buyer_id = ? AND product_id = ?",
			buyerID, body.ProductID,
		)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to update favorites.", err)
			return
		}
		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success":   true,
			"favorited": false,
			"message":   "Removed from favorites.",
		})
		return
	}
	if !errors.Is(err, sql.ErrNoRows) {
		utils.Error(w, http.StatusInternalServerError, "Unable to update favorites.", err)
		return
	}

	// Not favorited → add it
	_, err = db.Exec(
		"INSERT INTO favorites (buyer_id, product_id) VALUES (?, ?)",
		buyerID, body.ProductID,
	)
	if err != nil {
		utils.Error(w, http.StatusInternalServerError, "Unable to update favorites.", err)
		return
	}

	utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
		"success":   true,
		"favorited": true,
		"message":   "Added to favorites.",
	})
}
