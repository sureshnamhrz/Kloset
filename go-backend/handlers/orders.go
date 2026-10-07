package handlers

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"kloset-backend/middleware"
	"kloset-backend/models"
	"kloset-backend/utils"
)

// orderItemToBuy holds the values needed to build an order.
type orderItemToBuy struct {
	cartID    int64
	productID int64
	sellerID  int64
	price     float64
}

// ---------------------------------------------------------------------------
// POST /api/orders/create
//
// Creates an order.
//
// Body:
// {
//   "delivery_address": "...",
//   "phone": "...",
//   "payment_method": "cod" or "esewa",
//   "product_id": 0
// }
//
// If product_id is provided:
//     Buy Now
//
// Otherwise:
//     Checkout from cart
// ---------------------------------------------------------------------------

func CreateOrder(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Only POST requests are allowed.",
			)
			return
		}

		buyer := middleware.CurrentUser(r)

		if buyer == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please login first.",
			)
			return
		}

		var body struct {
			DeliveryAddress string `json:"delivery_address"`
			Phone           string `json:"phone"`
			PaymentMethod   string `json:"payment_method"`
			ProductID       int64  `json:"product_id"`
		}

		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid checkout information.",
			)
			return
		}

		deliveryAddress := strings.TrimSpace(body.DeliveryAddress)
		phone := strings.TrimSpace(body.Phone)
		paymentMethod := strings.ToLower(strings.TrimSpace(body.PaymentMethod))

		// Default to COD if the frontend does not send a method.
		if paymentMethod == "" {
			paymentMethod = "cod"
		}

		if deliveryAddress == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Delivery address is required.",
			)
			return
		}

		if phone == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Phone number is required.",
			)
			return
		}

		if paymentMethod != "cod" && paymentMethod != "esewa" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid payment method.",
			)
			return
		}

		// ---------------------------------------------------------------
		// Build order items
		// ---------------------------------------------------------------

		var items []orderItemToBuy
		var action string

		// ---------------------------------------------------------------
		// BUY NOW
		// ---------------------------------------------------------------

		if body.ProductID > 0 {

			action = "buy_now"

			var productID int64
			var sellerID int64
			var status string
			var price float64

			err := db.QueryRow(`
				SELECT
					product_id,
					seller_id,
					status,
					price
				FROM products
				WHERE product_id = ?
			`, body.ProductID).Scan(
				&productID,
				&sellerID,
				&status,
				&price,
			)

			if err != nil {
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

			if status != "available" {
				utils.Error(
					w,
					http.StatusBadRequest,
					"This product is no longer available.",
				)
				return
			}

			if buyer.UserID == sellerID {
				utils.Error(
					w,
					http.StatusBadRequest,
					"You cannot buy your own product.",
				)
				return
			}

			items = append(items, orderItemToBuy{
				productID: productID,
				sellerID:  sellerID,
				price:     price,
			})

		} else {

			// -----------------------------------------------------------
			// CART CHECKOUT
			// -----------------------------------------------------------

			action = "cart"

			rows, err := db.Query(`
				SELECT
					c.cart_id,
					c.product_id,
					p.seller_id,
					p.price,
					p.status
				FROM cart c
				INNER JOIN products p
					ON c.product_id = p.product_id
				WHERE c.buyer_id = ?
			`, buyer.UserID)

			if err != nil {
				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to load your cart.",
					err,
				)
				return
			}

			defer rows.Close()

			for rows.Next() {

				var item orderItemToBuy
				var status string

				if err := rows.Scan(
					&item.cartID,
					&item.productID,
					&item.sellerID,
					&item.price,
					&status,
				); err != nil {

					utils.Error(
						w,
						http.StatusInternalServerError,
						"Unable to read cart items.",
						err,
					)
					return
				}

				if status != "available" {
					utils.Error(
						w,
						http.StatusBadRequest,
						"One of the products in your cart is no longer available.",
					)
					return
				}

				if buyer.UserID == item.sellerID {
					utils.Error(
						w,
						http.StatusBadRequest,
						"You cannot purchase your own product.",
					)
					return
				}

				items = append(items, item)
			}

			if err := rows.Err(); err != nil {
				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to read cart.",
					err,
				)
				return
			}
		}

		if len(items) == 0 {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Your cart is empty.",
			)
			return
		}

		// ---------------------------------------------------------------
		// Calculate total on backend
		// Never trust the total sent by React.
		// ---------------------------------------------------------------

		var total float64

		for _, item := range items {
			total += item.price
		}

		// ---------------------------------------------------------------
		// Start transaction
		// ---------------------------------------------------------------

		tx, err := db.Begin()
		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to create order.",
				err,
			)
			return
		}

		rollback := func() {
			_ = tx.Rollback()
		}

		// ---------------------------------------------------------------
		// Determine initial order status
		// ---------------------------------------------------------------

		orderStatus := "pending"
		paymentStatus := "unpaid"

		if paymentMethod == "esewa" {
			orderStatus = "pending_payment"
		}

		// ---------------------------------------------------------------
		// Create order
		// ---------------------------------------------------------------

		res, err := tx.Exec(`
			INSERT INTO orders
			(
				buyer_id,
				total_amount,
				delivery_address,
				phone,
				status,
				payment_status,
				payment_method
			)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`,
			buyer.UserID,
			total,
			deliveryAddress,
			phone,
			orderStatus,
			paymentStatus,
			paymentMethod,
		)

		if err != nil {
			rollback()

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to create order.",
				err,
			)
			return
		}

		orderID, err := res.LastInsertId()

		if err != nil {
			rollback()

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to create order.",
				err,
			)
			return
		}

		// ---------------------------------------------------------------
		// Generate transaction UUID for eSewa
		// ---------------------------------------------------------------

		transactionUUID := ""

		if paymentMethod == "esewa" {

			transactionUUID = fmt.Sprintf(
				"KLOSET-%d-%d",
				orderID,
				time.Now().UnixNano(),
			)

			_, err = tx.Exec(`
				UPDATE orders
				SET transaction_uuid = ?
				WHERE order_id = ?
			`,
				transactionUUID,
				orderID,
			)

			if err != nil {
				rollback()

				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to prepare payment.",
					err,
				)
				return
			}
		}

		// ---------------------------------------------------------------
		// Create order items
		// ---------------------------------------------------------------

		for _, item := range items {

			_, err := tx.Exec(`
				INSERT INTO order_items
				(
					order_id,
					product_id,
					seller_id,
					quantity,
					price
				)
				VALUES (?, ?, ?, 1, ?)
			`,
				orderID,
				item.productID,
				item.sellerID,
				item.price,
			)

			if err != nil {
				rollback()

				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to create order items.",
					err,
				)
				return
			}

			// -----------------------------------------------------------
			// COD
			//
			// COD orders are confirmed immediately because there is
			// no online payment step.
			// -----------------------------------------------------------

			if paymentMethod == "cod" {

				result, err := tx.Exec(`
					UPDATE products
					SET status = 'sold'
					WHERE product_id = ?
					AND status = 'available'
				`,
					item.productID,
				)

				if err != nil {
					rollback()

					utils.Error(
						w,
						http.StatusInternalServerError,
						"Unable to reserve product.",
						err,
					)
					return
				}

				affected, err := result.RowsAffected()

				if err != nil {
					rollback()

					utils.Error(
						w,
						http.StatusInternalServerError,
						"Unable to reserve product.",
						err,
					)
					return
				}

				if affected == 0 {
					rollback()

					utils.Error(
						w,
						http.StatusConflict,
						"One of the products was just purchased by another buyer.",
					)
					return
				}
			}

			// -----------------------------------------------------------
			// eSewa
			//
			// DO NOT mark product as sold yet.
			//
			// It remains available until eSewa confirms payment.
			// The payment handler will later change it to sold.
			// -----------------------------------------------------------
		}

		// ---------------------------------------------------------------
		// Remove cart items
		//
		// We remove them for COD immediately.
		//
		// For eSewa, we also remove them from the cart because the order
		// has been created and the products are being processed for payment.
		// If payment fails, the failure handler can restore availability.
		// ---------------------------------------------------------------

		if action == "cart" {

			for _, item := range items {

				if item.cartID <= 0 {
					continue
				}

				_, err := tx.Exec(`
					DELETE FROM cart
					WHERE cart_id = ?
					AND buyer_id = ?
				`,
					item.cartID,
					buyer.UserID,
				)

				if err != nil {
					rollback()

					utils.Error(
						w,
						http.StatusInternalServerError,
						"Unable to update cart.",
						err,
					)
					return
				}
			}
		}

		// ---------------------------------------------------------------
		// Commit
		// ---------------------------------------------------------------

		if err := tx.Commit(); err != nil {
			rollback()

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to complete order.",
				err,
			)
			return
		}

		// ---------------------------------------------------------------
		// Response
		// ---------------------------------------------------------------

		response := map[string]interface{}{
			"success":        true,
			"message":        "Order created successfully.",
			"order_id":       orderID,
			"total_amount":   strconv.FormatFloat(total, 'f', 2, 64),
			"payment_method": paymentMethod,
			"payment_status": paymentStatus,
			"order_status":   orderStatus,
		}

		if transactionUUID != "" {
			response["transaction_uuid"] = transactionUUID
		}

		if paymentMethod == "cod" {
			response["message"] = "Order placed successfully."
		}

		utils.WriteJSON(
			w,
			http.StatusOK,
			response,
		)
	}
}

// ---------------------------------------------------------------------------
// GET /api/orders
// Buyer's order history
// ---------------------------------------------------------------------------

func GetOrders(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Only GET requests are allowed.",
			)
			return
		}

		buyer := middleware.CurrentUser(r)

		if buyer == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please login first.",
			)
			return
		}

		rows, err := db.Query(`
			SELECT
				order_id,
				buyer_id,
				total_amount,
				delivery_address,
				phone,
				status,
				payment_status,
				payment_method,
				COALESCE(transaction_uuid, ''),
				COALESCE(transaction_code, ''),
				created_at
			FROM orders
			WHERE buyer_id = ?
			ORDER BY created_at DESC
		`, buyer.UserID)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load orders.",
				err,
			)
			return
		}

		defer rows.Close()

		orders := []models.Order{}

		for rows.Next() {

			o, err := scanOrder(rows)

			if err != nil {
				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to load orders.",
					err,
				)
				return
			}

			o.Items, err = loadOrderItems(db, o.OrderID)

			if err != nil {
				utils.Error(
					w,
					http.StatusInternalServerError,
					"Unable to load order items.",
					err,
				)
				return
			}

			orders = append(orders, o)
		}

		if err := rows.Err(); err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load orders.",
				err,
			)
			return
		}

		utils.WriteJSON(
			w,
			http.StatusOK,
			map[string]interface{}{
				"success": true,
				"orders":  orders,
			},
		)
	}
}

// ---------------------------------------------------------------------------
// GET /api/order?id=
// Single buyer order
// ---------------------------------------------------------------------------

func GetOrder(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Only GET requests are allowed.",
			)
			return
		}

		buyer := middleware.CurrentUser(r)

		if buyer == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please login first.",
			)
			return
		}

		idStr := r.URL.Query().Get("id")

		orderID, err := strconv.ParseInt(idStr, 10, 64)

		if err != nil || orderID <= 0 {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid order ID.",
			)
			return
		}

		row := db.QueryRow(`
			SELECT
				order_id,
				buyer_id,
				total_amount,
				delivery_address,
				phone,
				status,
				payment_status,
				payment_method,
				COALESCE(transaction_uuid, ''),
				COALESCE(transaction_code, ''),
				created_at
			FROM orders
			WHERE order_id = ?
			AND buyer_id = ?
		`,
			orderID,
			buyer.UserID,
		)

		o, err := scanOrder(row)

		if err != nil {

			if errors.Is(err, sql.ErrNoRows) {
				utils.Error(
					w,
					http.StatusNotFound,
					"Order not found.",
				)
				return
			}

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load order.",
				err,
			)
			return
		}

		o.Items, err = loadOrderItems(db, o.OrderID)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Unable to load order items.",
				err,
			)
			return
		}

		utils.WriteJSON(
			w,
			http.StatusOK,
			map[string]interface{}{
				"success": true,
				"order":   o,
			},
		)
	}
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func scanOrder(sc interface {
	Scan(...interface{}) error
}) (models.Order, error) {

	o := models.Order{}

	err := sc.Scan(
		&o.OrderID,
		&o.BuyerID,
		&o.TotalAmount,
		&o.DeliveryAddress,
		&o.Phone,
		&o.Status,
		&o.PaymentStatus,
		&o.PaymentMethod,
		&o.TransactionUUID,
		&o.TransactionCode,
		&o.CreatedAt,
	)

	return o, err
}

// ---------------------------------------------------------------------------
// Load order items
// ---------------------------------------------------------------------------

func loadOrderItems(
	db *sql.DB,
	orderID int64,
) ([]models.OrderItem, error) {

	rows, err := db.Query(`
		SELECT
			oi.order_item_id,
			oi.order_id,
			oi.product_id,
			oi.seller_id,
			oi.quantity,
			oi.price,
			p.product_name,
			p.image,
			p.size,
			p.condition_status
		FROM order_items oi
		INNER JOIN products p
			ON oi.product_id = p.product_id
		WHERE oi.order_id = ?
		ORDER BY oi.order_item_id ASC
	`, orderID)

	if err != nil {
		return nil, err
	}

	defer rows.Close()

	items := []models.OrderItem{}

	for rows.Next() {

		var item models.OrderItem

		if err := rows.Scan(
			&item.OrderItemID,
			&item.OrderID,
			&item.ProductID,
			&item.SellerID,
			&item.Quantity,
			&item.Price,
			&item.ProductName,
			&item.Image,
			&item.Size,
			&item.ConditionStatus,
		); err != nil {
			return nil, err
		}

		items = append(items, item)
	}

	return items, rows.Err()
}
