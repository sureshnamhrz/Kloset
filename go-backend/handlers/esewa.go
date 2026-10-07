package handlers

import (
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"kloset-backend/config"
	"kloset-backend/middleware"
	"kloset-backend/utils"
)

// ------------------------------------------------------------
// Generate eSewa HMAC-SHA256 signature
// ------------------------------------------------------------

func generateEsewaSignature(message string, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(message))

	return base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

// ------------------------------------------------------------
// POST /api/payment/esewa/initiate
//
// This endpoint prepares the data that React will submit to eSewa.
// ------------------------------------------------------------

func InitiateEsewaPayment(
	db *sql.DB,
	cfg *config.Config,
) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Only POST requests are allowed.",
			)
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			utils.Error(
				w,
				http.StatusUnauthorized,
				"Please login first.",
			)
			return
		}

		var body struct {
			OrderID int64 `json:"order_id"`
		}

		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid payment request.",
			)
			return
		}

		if body.OrderID <= 0 {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid order ID.",
			)
			return
		}

		// --------------------------------------------------------
		// Load order
		// --------------------------------------------------------

		var (
			orderID         int64
			buyerID         int64
			totalAmount     float64
			paymentStatus   string
			paymentMethod   string
			transactionUUID string
		)

		err := db.QueryRow(`
			SELECT
				order_id,
				buyer_id,
				total_amount,
				payment_status,
				payment_method,
				COALESCE(transaction_uuid, '')
			FROM orders
			WHERE order_id = ?
			AND buyer_id = ?
		`,
			body.OrderID,
			user.UserID,
		).Scan(
			&orderID,
			&buyerID,
			&totalAmount,
			&paymentStatus,
			&paymentMethod,
			&transactionUUID,
		)

		if err != nil {

			if err == sql.ErrNoRows {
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

		_ = buyerID

		// --------------------------------------------------------
		// Validate payment method
		// --------------------------------------------------------

		if paymentMethod != "esewa" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"This order is not an eSewa order.",
			)
			return
		}

		if paymentStatus == "paid" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"This order has already been paid.",
			)
			return
		}

		if transactionUUID == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Payment transaction is not prepared.",
			)
			return
		}

		// --------------------------------------------------------
		// Format amount
		// --------------------------------------------------------

		amount := fmt.Sprintf("%.2f", totalAmount)

		// No tax
		taxAmount := "0"

		// No extra service charge
		serviceCharge := "0"

		// Free delivery for KLOSET
		deliveryCharge := "0"

		total := amount

		// --------------------------------------------------------
		// Fields used by eSewa signature
		// --------------------------------------------------------

		signedFieldNames := "total_amount,transaction_uuid,product_code"

		signatureMessage :=
			"total_amount=" + total +
				",transaction_uuid=" + transactionUUID +
				",product_code=" + cfg.EsewaProductCode

		signature := generateEsewaSignature(
			signatureMessage,
			cfg.EsewaSecretKey,
		)

		// --------------------------------------------------------
		// Send payment information to React
		// --------------------------------------------------------

		utils.WriteJSON(
			w,
			http.StatusOK,
			map[string]interface{}{
				"success": true,

				"payment_url": cfg.EsewaPaymentURL,

				"form_data": map[string]string{
					"amount":                  amount,
					"tax_amount":              taxAmount,
					"total_amount":            total,
					"transaction_uuid":        transactionUUID,
					"product_code":            cfg.EsewaProductCode,
					"product_service_charge":  serviceCharge,
					"product_delivery_charge": deliveryCharge,
					"success_url":             cfg.EsewaSuccessURL,
					"failure_url":             cfg.EsewaFailureURL,
					"signed_field_names":      signedFieldNames,
					"signature":               signature,
				},
			},
		)
	}
}

// ------------------------------------------------------------
// GET /api/payment/esewa/success
//
// eSewa redirects the browser here after successful payment.
// The response data is Base64 encoded.
// ------------------------------------------------------------

func EsewaSuccess(
	db *sql.DB,
	cfg *config.Config,
) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		data := r.URL.Query().Get("data")

		if data == "" {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Missing payment response.",
			)
			return
		}

		// --------------------------------------------------------
		// Decode Base64 response
		// --------------------------------------------------------

		decoded, err := base64.StdEncoding.DecodeString(data)

		if err != nil {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Invalid payment response.",
			)
			return
		}

		// --------------------------------------------------------
		// Decode JSON
		// --------------------------------------------------------

		var response map[string]interface{}

		if err := json.Unmarshal(decoded, &response); err != nil {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to read payment response.",
			)
			return
		}

		// --------------------------------------------------------
		// Get important values
		// --------------------------------------------------------

		status := fmt.Sprint(response["status"])
		transactionUUID := fmt.Sprint(response["transaction_uuid"])
		productCode := fmt.Sprint(response["product_code"])
		transactionCode := fmt.Sprint(response["transaction_code"])
		signedFieldNames := fmt.Sprint(response["signed_field_names"])
		returnedSignature := fmt.Sprint(response["signature"])

		// --------------------------------------------------------
		// Basic validation
		// --------------------------------------------------------

		if status != "COMPLETE" {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Payment was not completed.",
			)
			return
		}

		if transactionUUID == "" ||
			transactionCode == "" ||
			productCode != cfg.EsewaProductCode {

			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Invalid payment information.",
			)
			return
		}

		// --------------------------------------------------------
		// Verify eSewa response signature
		// --------------------------------------------------------

		signatureMessage, err :=
			buildEsewaResponseSignatureMessage(
				response,
				signedFieldNames,
			)

		if err != nil {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to verify payment.",
			)
			return
		}

		expectedSignature :=
			generateEsewaSignature(
				signatureMessage,
				cfg.EsewaSecretKey,
			)

		if !hmac.Equal(
			[]byte(expectedSignature),
			[]byte(returnedSignature),
		) {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Payment signature verification failed.",
			)
			return
		}

		// --------------------------------------------------------
		// Get amount from response
		// --------------------------------------------------------

		returnedAmount := fmt.Sprint(response["total_amount"])

		amount, err := strconv.ParseFloat(
			returnedAmount,
			64,
		)

		if err != nil {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Invalid payment amount.",
			)
			return
		}

		// --------------------------------------------------------
		// Find order
		// --------------------------------------------------------

		var (
			orderID       int64
			orderAmount   float64
			paymentStatus string
		)

		err = db.QueryRow(`
			SELECT
				order_id,
				total_amount,
				payment_status
			FROM orders
			WHERE transaction_uuid = ?
			AND payment_method = 'esewa'
		`,
			transactionUUID,
		).Scan(
			&orderID,
			&orderAmount,
			&paymentStatus,
		)

		if err != nil {

			if err == sql.ErrNoRows {
				redirectEsewaResult(
					w,
					cfg,
					"failed",
					"Order not found.",
				)
				return
			}

			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to find order.",
			)
			return
		}

		// --------------------------------------------------------
		// Make sure amount matches KLOSET order
		// --------------------------------------------------------

		if fmt.Sprintf("%.2f", amount) !=
			fmt.Sprintf("%.2f", orderAmount) {

			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Payment amount does not match the order.",
			)
			return
		}

		// Already paid?
		if paymentStatus == "paid" {
			redirectEsewaResult(
				w,
				cfg,
				"success",
				"Payment already confirmed.",
			)
			return
		}

		// --------------------------------------------------------
		// Update order
		// --------------------------------------------------------

		tx, err := db.Begin()

		if err != nil {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to update payment.",
			)
			return
		}

		_, err = tx.Exec(`
			UPDATE orders
			SET
				payment_status = 'paid',
				status = 'confirmed',
				transaction_code = ?
			WHERE order_id = ?
			AND payment_status <> 'paid'
		`,
			transactionCode,
			orderID,
		)

		if err != nil {
			_ = tx.Rollback()

			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to confirm payment.",
			)
			return
		}

		// --------------------------------------------------------
		// Mark products as sold
		// --------------------------------------------------------

		_, err = tx.Exec(`
			UPDATE products p
			INNER JOIN order_items oi
				ON oi.product_id = p.product_id
			SET p.status = 'sold'
			WHERE oi.order_id = ?
			AND p.status = 'available'
		`,
			orderID,
		)

		if err != nil {
			_ = tx.Rollback()

			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to update purchased products.",
			)
			return
		}

		if err := tx.Commit(); err != nil {
			redirectEsewaResult(
				w,
				cfg,
				"failed",
				"Unable to complete payment.",
			)
			return
		}

		redirectEsewaResult(
			w,
			cfg,
			"success",
			"Payment completed successfully.",
		)
	}
}

// ------------------------------------------------------------
// GET /api/payment/esewa/failure
// ------------------------------------------------------------

func EsewaFailure(
	db *sql.DB,
	cfg *config.Config,
) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		data := r.URL.Query().Get("data")

		// Try to decode the transaction UUID so we can update
		// the corresponding order.
		if data != "" {

			decoded, err := base64.StdEncoding.DecodeString(data)

			if err == nil {

				var response map[string]interface{}

				if json.Unmarshal(decoded, &response) == nil {

					transactionUUID :=
						fmt.Sprint(response["transaction_uuid"])

					if transactionUUID != "" {

						_, _ = db.Exec(`
							UPDATE orders
							SET
								payment_status = 'failed',
								status = 'payment_failed'
							WHERE transaction_uuid = ?
							AND payment_status <> 'paid'
						`,
							transactionUUID,
						)
					}
				}
			}
		}

		redirectEsewaResult(
			w,
			cfg,
			"failed",
			"eSewa payment was cancelled or failed.",
		)
	}
}

// ------------------------------------------------------------
// Build signature message from eSewa response
// ------------------------------------------------------------

func buildEsewaResponseSignatureMessage(
	response map[string]interface{},
	signedFieldNames string,
) (string, error) {

	fields := strings.Split(
		signedFieldNames,
		",",
	)

	if len(fields) == 0 {
		return "", fmt.Errorf("no signed fields")
	}

	values := make([]string, 0, len(fields))

	for _, field := range fields {

		field = strings.TrimSpace(field)

		if field == "" {
			continue
		}

		value, exists := response[field]

		if !exists {
			return "", fmt.Errorf(
				"missing signed field: %s",
				field,
			)
		}

		values = append(
			values,
			field+"="+fmt.Sprint(value),
		)
	}

	return strings.Join(values, ","), nil
}

// ------------------------------------------------------------
// Redirect back to React
// ------------------------------------------------------------

func redirectEsewaResult(
	w http.ResponseWriter,
	cfg *config.Config,
	result string,
	message string,
) {

	target := cfg.AllowedOrigin +
		"/payment/result?status=" +
		url.QueryEscape(result) +
		"&message=" +
		url.QueryEscape(message)

	http.Redirect(
		w,
		nil,
		target,
		http.StatusSeeOther,
	)
}

// ------------------------------------------------------------
// Prevent unused import if project tooling checks it.
// ------------------------------------------------------------

var _ = io.EOF
