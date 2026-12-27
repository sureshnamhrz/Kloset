package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"kloset-backend/utils"
)

var adminViews = map[string]string{
	"users": `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.account_status, u.location, u.created_at,
			u.subscription_status,
			(SELECT COUNT(*) FROM products p WHERE p.seller_id = u.user_id) AS listings,
			(SELECT COUNT(*) FROM order_items oi WHERE oi.seller_id = u.user_id) AS items_sold,
			(SELECT COUNT(*) FROM orders o WHERE o.buyer_id = u.user_id) AS orders_placed,
			(SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.buyer_id = u.user_id AND o.payment_status = 'paid' AND o.status <> 'refund_needed') AS spent
		FROM users u ORDER BY u.user_id DESC`,
	"products": `SELECT p.product_id, p.product_name, p.price, p.status, p.category, p.image, p.created_at,
			p.seller_id, u.name AS seller_name
		FROM products p INNER JOIN users u ON u.user_id = p.seller_id ORDER BY p.product_id DESC`,
	"orders": `SELECT o.order_id, o.total_amount, o.status, o.payment_status, o.payment_method,
			o.transaction_code, o.delivery_address, o.phone, o.created_at, o.buyer_id, u.name AS buyer_name
		FROM orders o INNER JOIN users u ON u.user_id = o.buyer_id ORDER BY o.order_id DESC`,
	"reports": `SELECT r.report_id, r.reason, r.status, r.created_at, r.product_id, p.product_name,
			p.status AS product_status, u.name AS reporter_name
		FROM reports r
		INNER JOIN users u ON u.user_id = r.reporter_id
		LEFT JOIN products p ON p.product_id = r.product_id
		ORDER BY r.report_id DESC`,
}

// GET /api/admin?view=overview|users|products|orders|reports
func AdminView(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodGet) {
			return
		}
		releaseExpired(db)

		view := r.URL.Query().Get("view")
		query, ok := adminViews[view]
		if view == "overview" {
			query, ok = `SELECT
				(SELECT COUNT(*) FROM users WHERE role = 'buyer') AS buyers,
				(SELECT COUNT(*) FROM users WHERE role = 'seller') AS sellers,
				(SELECT COUNT(*) FROM products WHERE status = 'available') AS live_listings,
				(SELECT COUNT(*) FROM products WHERE status = 'sold') AS sold_items,
				(SELECT COUNT(*) FROM orders) AS orders,
				(SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE payment_status = 'paid' AND status <> 'refund_needed') AS paid_sales,
				(SELECT COUNT(*) FROM orders WHERE status = 'refund_needed') AS refunds_due,
				(SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports`, true
		}
		if !ok {
			utils.Error(w, http.StatusBadRequest, "Unknown view.")
			return
		}

		rows, err := queryMaps(db, query)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to load admin data.", err)
			return
		}
		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{"success": true, "rows": rows})
	}
}

// POST /api/admin/action  {action, id}
func AdminAction(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodPost) {
			return
		}
		var body struct {
			Action string `json:"action"`
			ID     int64  `json:"id"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil || body.ID <= 0 {
			utils.Error(w, http.StatusBadRequest, "Invalid request.")
			return
		}

		var res sql.Result
		var err error
		switch body.Action {
		case "suspend_user":
			res, err = db.Exec(`UPDATE users SET account_status = 'suspended' WHERE user_id = ? AND role <> 'admin'`, body.ID)
		case "activate_user":
			res, err = db.Exec(`UPDATE users SET account_status = 'active' WHERE user_id = ?`, body.ID)
		case "remove_product":
			res, err = db.Exec(`UPDATE products SET status = 'removed' WHERE product_id = ? AND status = 'available'`, body.ID)
		case "restore_product":
			res, err = db.Exec(`UPDATE products SET status = 'available' WHERE product_id = ? AND status = 'removed'`, body.ID)
		case "resolve_report":
			res, err = db.Exec(`UPDATE reports SET status = 'resolved' WHERE report_id = ? AND status = 'open'`, body.ID)
		case "mark_refunded":
			res, err = db.Exec(`UPDATE orders SET status = 'cancelled', payment_status = 'refunded'
				WHERE order_id = ? AND status = 'refund_needed'`, body.ID)
		case "cancel_order":
			var sent int
			if err := db.QueryRow(`SELECT COUNT(*) FROM order_items WHERE order_id = ? AND fulfil_status <> 'pending'`, body.ID).Scan(&sent); err != nil || sent > 0 {
				utils.Error(w, http.StatusBadRequest, "Items have already been shipped, so this order cannot be cancelled.", err)
				return
			}
			if err := cancelOrder(db, body.ID); err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to cancel order.", err)
				return
			}
			utils.Success(w, http.StatusOK, "Order cancelled.")
			return
		default:
			utils.Error(w, http.StatusBadRequest, "Unknown action.")
			return
		}

		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to complete that action.", err)
			return
		}
		if n, _ := res.RowsAffected(); n == 0 {
			utils.Error(w, http.StatusBadRequest, "Nothing changed. Refresh and try again.")
			return
		}
		utils.Success(w, http.StatusOK, "Done.")
	}
}
