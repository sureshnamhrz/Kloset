package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"kloset-backend/middleware"
	"kloset-backend/utils"
)

// releaseExpired cancels abandoned eSewa orders so their items go back on sale.
func releaseExpired(db *sql.DB) {
	rows, err := queryMaps(db, `SELECT order_id FROM orders
		WHERE status = 'pending_payment' AND payment_status <> 'paid'
		AND created_at < NOW() - INTERVAL 30 MINUTE`)
	if err != nil {
		return
	}
	for _, r := range rows {
		_ = cancelOrder(db, r["order_id"])
	}
}

// cancelOrder cancels an order and puts its items back on sale.
func cancelOrder(db *sql.DB, orderID interface{}) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	res, err := tx.Exec(`UPDATE orders SET status = 'cancelled'
		WHERE order_id = ? AND status NOT IN ('cancelled', 'delivered', 'refund_needed')`, orderID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil
	}

	// A paid order that gets cancelled must be refunded by the admin.
	if _, err := tx.Exec(`UPDATE orders SET status = 'refund_needed'
		WHERE order_id = ? AND payment_status = 'paid'`, orderID); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE products SET status = 'available'
		WHERE status IN ('reserved', 'sold')
		AND product_id IN (SELECT product_id FROM order_items WHERE order_id = ?)
		AND product_id NOT IN (SELECT oi.product_id FROM order_items oi
			INNER JOIN orders o ON o.order_id = oi.order_id
			WHERE o.order_id <> ? AND o.status IN ('pending', 'pending_payment', 'confirmed', 'shipped', 'delivered'))`,
		orderID, orderID); err != nil {
		return err
	}
	return tx.Commit()
}

// refreshOrderStatus derives an order's status from its items.
func refreshOrderStatus(db *sql.DB, orderID int64) error {
	var total, shipped, delivered int
	err := db.QueryRow(`SELECT COUNT(*),
		COALESCE(SUM(CASE WHEN fulfil_status IN ('shipped','delivered') THEN 1 ELSE 0 END), 0),
		COALESCE(SUM(CASE WHEN fulfil_status = 'delivered' THEN 1 ELSE 0 END), 0)
		FROM order_items WHERE order_id = ?`, orderID).Scan(&total, &shipped, &delivered)
	if err != nil || total == 0 {
		return err
	}

	if delivered == total {
		// Cash on delivery is collected when the parcel arrives.
		_, err = db.Exec(`UPDATE orders SET status = 'delivered', payment_status = 'paid' WHERE order_id = ?`, orderID)
	} else if shipped == total {
		_, err = db.Exec(`UPDATE orders SET status = 'shipped' WHERE order_id = ?`, orderID)
	}
	return err
}

// POST /api/orders/action  {order_id, action: "cancel" | "received"}
func BuyerOrderAction(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodPost) {
			return
		}
		user := middleware.CurrentUser(r)

		var body struct {
			OrderID int64  `json:"order_id"`
			Action  string `json:"action"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil {
			utils.Error(w, http.StatusBadRequest, "Invalid request.")
			return
		}

		var status, paymentStatus string
		if err := db.QueryRow(`SELECT status, payment_status FROM orders WHERE order_id = ? AND buyer_id = ?`,
			body.OrderID, user.UserID).Scan(&status, &paymentStatus); err != nil {
			utils.Error(w, http.StatusNotFound, "Order not found.")
			return
		}

		switch body.Action {
		case "cancel":
			var sent int
			if err := db.QueryRow(`SELECT COUNT(*) FROM order_items WHERE order_id = ? AND fulfil_status <> 'pending'`,
				body.OrderID).Scan(&sent); err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to cancel order.", err)
				return
			}
			if sent > 0 || (status != "pending" && status != "pending_payment" && status != "confirmed") {
				utils.Error(w, http.StatusBadRequest, "This order can no longer be cancelled.")
				return
			}
			if err := cancelOrder(db, body.OrderID); err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to cancel order.", err)
				return
			}
			utils.Success(w, http.StatusOK, "Order cancelled.")

		case "received":
			res, err := db.Exec(`UPDATE order_items SET fulfil_status = 'delivered'
				WHERE order_id = ? AND fulfil_status = 'shipped'`, body.OrderID)
			if err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to update order.", err)
				return
			}
			if n, _ := res.RowsAffected(); n == 0 {
				utils.Error(w, http.StatusBadRequest, "Nothing has been shipped yet.")
				return
			}
			if err := refreshOrderStatus(db, body.OrderID); err != nil {
				utils.Error(w, http.StatusInternalServerError, "Unable to update order.", err)
				return
			}
			utils.Success(w, http.StatusOK, "Marked as received.")

		default:
			utils.Error(w, http.StatusBadRequest, "Unknown action.")
		}
	}
}

// GET /api/seller/orders  - the seller's sales and summary figures
func SellerOrders(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodGet) {
			return
		}
		releaseExpired(db)
		seller := middleware.CurrentUser(r)

		sales, err := queryMaps(db, `SELECT oi.order_item_id, oi.order_id, oi.product_id, oi.price, oi.fulfil_status,
				o.status, o.payment_status, o.payment_method, o.delivery_address, o.phone, o.created_at,
				u.name AS buyer_name, p.product_name, p.image, p.size
			FROM order_items oi
			INNER JOIN orders o ON o.order_id = oi.order_id
			INNER JOIN users u ON u.user_id = o.buyer_id
			INNER JOIN products p ON p.product_id = oi.product_id
			WHERE oi.seller_id = ?
			ORDER BY oi.order_item_id DESC`, seller.UserID)
		if err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to load sales.", err)
			return
		}

		stats, err := queryMaps(db, `SELECT
			(SELECT COUNT(*) FROM products WHERE seller_id = ? AND status = 'available') AS active_listings,
			(SELECT COUNT(*) FROM order_items oi INNER JOIN orders o ON o.order_id = oi.order_id
				WHERE oi.seller_id = ? AND o.status IN ('pending','confirmed') AND oi.fulfil_status = 'pending') AS to_ship,
			(SELECT COALESCE(SUM(oi.price), 0) FROM order_items oi INNER JOIN orders o ON o.order_id = oi.order_id
				WHERE oi.seller_id = ? AND o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refund_needed')) AS earnings,
			(SELECT COUNT(*) FROM reviews WHERE seller_id = ?) AS review_count,
			(SELECT COALESCE(AVG(rating), 0) FROM reviews WHERE seller_id = ?) AS rating`,
			seller.UserID, seller.UserID, seller.UserID, seller.UserID, seller.UserID)
		if err != nil || len(stats) == 0 {
			utils.Error(w, http.StatusInternalServerError, "Unable to load sales.", err)
			return
		}

		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{"success": true, "sales": sales, "stats": stats[0]})
	}
}

// POST /api/seller/orders/update  {order_item_id, status: "shipped" | "delivered"}
func UpdateSale(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireMethod(w, r, http.MethodPost) {
			return
		}
		seller := middleware.CurrentUser(r)

		var body struct {
			OrderItemID int64  `json:"order_item_id"`
			Status      string `json:"status"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil {
			utils.Error(w, http.StatusBadRequest, "Invalid request.")
			return
		}

		var orderID int64
		var current, orderStatus string
		if err := db.QueryRow(`SELECT oi.order_id, oi.fulfil_status, o.status FROM order_items oi
			INNER JOIN orders o ON o.order_id = oi.order_id
			WHERE oi.order_item_id = ? AND oi.seller_id = ?`, body.OrderItemID, seller.UserID).
			Scan(&orderID, &current, &orderStatus); err != nil {
			utils.Error(w, http.StatusNotFound, "Sale not found.")
			return
		}

		next := strings.ToLower(body.Status)
		allowed := (current == "pending" && next == "shipped") || (current == "shipped" && next == "delivered")
		active := orderStatus == "pending" || orderStatus == "confirmed" || orderStatus == "shipped"
		if !allowed || !active {
			utils.Error(w, http.StatusBadRequest, "This sale cannot be moved to that step.")
			return
		}

		if _, err := db.Exec(`UPDATE order_items SET fulfil_status = ? WHERE order_item_id = ?`, next, body.OrderItemID); err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to update sale.", err)
			return
		}
		if err := refreshOrderStatus(db, orderID); err != nil {
			utils.Error(w, http.StatusInternalServerError, "Unable to update sale.", err)
			return
		}
		utils.Success(w, http.StatusOK, "Sale updated.")
	}
}
