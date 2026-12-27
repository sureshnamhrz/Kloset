package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"kloset-backend/middleware"
)

// =====================================================
// REQUEST STRUCTS
// =====================================================

type CreateConversationRequest struct {
	ProductID int64 `json:"product_id"`
}

type SendMessageRequest struct {
	ConversationID int64  `json:"conversation_id"`
	MessageText    string `json:"message_text"`
}

// =====================================================
// CREATE CONVERSATION
// POST /api/conversations/create
// =====================================================

func CreateConversation(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodPost {
			http.Error(
				w,
				`{"success":false,"message":"Method not allowed"}`,
				http.StatusMethodNotAllowed,
			)
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			http.Error(
				w,
				`{"success":false,"message":"Please login first"}`,
				http.StatusUnauthorized,
			)
			return
		}

		var req CreateConversationRequest

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Invalid request"}`,
				http.StatusBadRequest,
			)
			return
		}

		if req.ProductID <= 0 {
			http.Error(
				w,
				`{"success":false,"message":"Invalid product ID"}`,
				http.StatusBadRequest,
			)
			return
		}

		// =================================================
		// FIND PRODUCT AND SELLER
		// =================================================

		var sellerID int64
		var productName string

		err := db.QueryRow(`
			SELECT seller_id, product_name
			FROM products
			WHERE product_id = ?
		`, req.ProductID).Scan(
			&sellerID,
			&productName,
		)

		if err != nil {
			if err == sql.ErrNoRows {
				http.Error(
					w,
					`{"success":false,"message":"Product not found"}`,
					http.StatusNotFound,
				)
				return
			}

			http.Error(
				w,
				`{"success":false,"message":"Failed to find product"}`,
				http.StatusInternalServerError,
			)
			return
		}

		// Seller cannot message themselves
		if user.UserID == sellerID {
			http.Error(
				w,
				`{"success":false,"message":"You cannot message yourself"}`,
				http.StatusBadRequest,
			)
			return
		}

		// Only buyers can start conversations
		if user.Role != "buyer" {
			http.Error(
				w,
				`{"success":false,"message":"Only buyers can start a conversation"}`,
				http.StatusForbidden,
			)
			return
		}

		buyerID := user.UserID

		// =================================================
		// CHECK EXISTING CONVERSATION
		// =================================================

		var conversationID int64

		err = db.QueryRow(`
			SELECT conversation_id
			FROM conversations
			WHERE buyer_id = ?
			AND seller_id = ?
			AND product_id = ?
			LIMIT 1
		`,
			buyerID,
			sellerID,
			req.ProductID,
		).Scan(&conversationID)

		if err == nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success":         true,
				"conversation_id": conversationID,
				"product_id":      req.ProductID,
				"product_name":    productName,
				"existing":        true,
			})
			return
		}

		if err != sql.ErrNoRows {
			http.Error(
				w,
				`{"success":false,"message":"Failed to check conversation"}`,
				http.StatusInternalServerError,
			)
			return
		}

		// =================================================
		// CREATE NEW CONVERSATION
		// =================================================

		result, err := db.Exec(`
			INSERT INTO conversations
				(buyer_id, seller_id, product_id)
			VALUES (?, ?, ?)
		`,
			buyerID,
			sellerID,
			req.ProductID,
		)

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to create conversation"}`,
				http.StatusInternalServerError,
			)
			return
		}

		conversationID, err = result.LastInsertId()

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to get conversation ID"}`,
				http.StatusInternalServerError,
			)
			return
		}

		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":         true,
			"conversation_id": conversationID,
			"product_id":      req.ProductID,
			"product_name":    productName,
			"existing":        false,
		})
	}
}

// =====================================================
// LIST CONVERSATIONS
// GET /api/conversations
//
// IMPORTANT:
// Only conversations that contain at least ONE actual
// message are returned.
// =====================================================

func ListConversations(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodGet {
			http.Error(
				w,
				`{"success":false,"message":"Method not allowed"}`,
				http.StatusMethodNotAllowed,
			)
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			http.Error(
				w,
				`{"success":false,"message":"Please login first"}`,
				http.StatusUnauthorized,
			)
			return
		}

		// =================================================
		// ONLY RETURN CONVERSATIONS THAT HAVE MESSAGES
		// =================================================

		query := `
			SELECT
				c.conversation_id,
				c.buyer_id,
				c.seller_id,
				c.product_id,
				c.created_at,
				c.updated_at,

				p.product_name,
				p.price,
				p.image,

				buyer.name,
				seller.name,

				lm.message_id,
				lm.sender_id,
				lm.message_text,
				lm.created_at

			FROM conversations c

			LEFT JOIN products p
				ON c.product_id = p.product_id

			LEFT JOIN users buyer
				ON c.buyer_id = buyer.user_id

			LEFT JOIN users seller
				ON c.seller_id = seller.user_id

			LEFT JOIN (
				SELECT
					m1.conversation_id,
					m1.message_id,
					m1.sender_id,
					m1.message_text,
					m1.created_at

				FROM messages m1

				INNER JOIN (
					SELECT
						conversation_id,
						MAX(message_id) AS max_message_id

					FROM messages

					GROUP BY conversation_id
				) m2
					ON m1.conversation_id = m2.conversation_id
					AND m1.message_id = m2.max_message_id

			) lm
				ON c.conversation_id = lm.conversation_id

			WHERE
				(c.buyer_id = ? OR c.seller_id = ?)

				AND EXISTS (
					SELECT 1
					FROM messages m
					WHERE m.conversation_id = c.conversation_id
				)

			ORDER BY c.updated_at DESC
		`

		rows, err := db.Query(
			query,
			user.UserID,
			user.UserID,
		)

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to load conversations"}`,
				http.StatusInternalServerError,
			)
			return
		}

		defer rows.Close()

		conversations := []map[string]interface{}{}

		for rows.Next() {
			var (
				conversationID int64
				buyerID        int64
				sellerID       int64
				productID      sql.NullInt64

				createdAt time.Time
				updatedAt time.Time

				productName sql.NullString
				price       sql.NullFloat64
				image       sql.NullString

				buyerName  sql.NullString
				sellerName sql.NullString

				lastMessageID       sql.NullInt64
				lastMessageSenderID sql.NullInt64
				lastMessage         sql.NullString
				lastMessageAt       sql.NullTime
			)

			err := rows.Scan(
				&conversationID,
				&buyerID,
				&sellerID,
				&productID,

				&createdAt,
				&updatedAt,

				&productName,
				&price,
				&image,

				&buyerName,
				&sellerName,

				&lastMessageID,
				&lastMessageSenderID,
				&lastMessage,
				&lastMessageAt,
			)

			if err != nil {
				http.Error(
					w,
					`{"success":false,"message":"Failed to read conversations"}`,
					http.StatusInternalServerError,
				)
				return
			}

			// =================================================
			// DETERMINE OTHER USER
			// =================================================

			var otherUserID int64
			var otherUserName string

			if user.UserID == buyerID {
				otherUserID = sellerID
				otherUserName = sellerName.String
			} else {
				otherUserID = buyerID
				otherUserName = buyerName.String
			}

			conversation := map[string]interface{}{
				"conversation_id": conversationID,
				"buyer_id":        buyerID,
				"seller_id":       sellerID,
				"product_id":      productID.Int64,
				"product_name":    productName.String,
				"price":           price.Float64,
				"image":           image.String,
				"other_user_id":   otherUserID,
				"other_user_name": otherUserName,
				"created_at":      createdAt,
				"updated_at":      updatedAt,

				// Latest message
				"last_message_id":        lastMessageID.Int64,
				"last_message_sender_id": lastMessageSenderID.Int64,
				"last_message":           lastMessage.String,
				"last_message_at":        lastMessageAt.Time,
			}

			conversations = append(
				conversations,
				conversation,
			)
		}

		if err := rows.Err(); err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to read conversations"}`,
				http.StatusInternalServerError,
			)
			return
		}

		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":       true,
			"conversations": conversations,
		})
	}
}

// =====================================================
// GET MESSAGES
// GET /api/messages?conversation_id=1
// =====================================================

func GetMessages(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodGet {
			http.Error(
				w,
				`{"success":false,"message":"Method not allowed"}`,
				http.StatusMethodNotAllowed,
			)
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			http.Error(
				w,
				`{"success":false,"message":"Please login first"}`,
				http.StatusUnauthorized,
			)
			return
		}

		conversationIDText := r.URL.Query().Get("conversation_id")

		if conversationIDText == "" {
			http.Error(
				w,
				`{"success":false,"message":"Conversation ID is required"}`,
				http.StatusBadRequest,
			)
			return
		}

		conversationID, err := strconv.ParseInt(
			conversationIDText,
			10,
			64,
		)

		if err != nil || conversationID <= 0 {
			http.Error(
				w,
				`{"success":false,"message":"Invalid conversation ID"}`,
				http.StatusBadRequest,
			)
			return
		}

		// =================================================
		// VERIFY USER IS PART OF CONVERSATION
		// =================================================

		var buyerID int64
		var sellerID int64

		err = db.QueryRow(`
			SELECT buyer_id, seller_id
			FROM conversations
			WHERE conversation_id = ?
		`,
			conversationID,
		).Scan(
			&buyerID,
			&sellerID,
		)

		if err != nil {
			if err == sql.ErrNoRows {
				http.Error(
					w,
					`{"success":false,"message":"Conversation not found"}`,
					http.StatusNotFound,
				)
				return
			}

			http.Error(
				w,
				`{"success":false,"message":"Failed to find conversation"}`,
				http.StatusInternalServerError,
			)
			return
		}

		if user.UserID != buyerID && user.UserID != sellerID {
			http.Error(
				w,
				`{"success":false,"message":"You are not part of this conversation"}`,
				http.StatusForbidden,
			)
			return
		}

		// =================================================
		// LOAD MESSAGES
		// =================================================

		rows, err := db.Query(`
			SELECT
				m.message_id,
				m.conversation_id,
				m.sender_id,
				u.name,
				m.message_text,
				m.is_read,
				m.created_at

			FROM messages m

			LEFT JOIN users u
				ON m.sender_id = u.user_id

			WHERE m.conversation_id = ?

			ORDER BY
				m.created_at ASC,
				m.message_id ASC
		`,
			conversationID,
		)

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to load messages"}`,
				http.StatusInternalServerError,
			)
			return
		}

		defer rows.Close()

		messages := []map[string]interface{}{}

		for rows.Next() {
			var (
				messageID         int64
				conversationIDRes int64
				senderID          int64
				senderName        sql.NullString
				messageText       string
				isRead            bool
				createdAt         time.Time
			)

			err := rows.Scan(
				&messageID,
				&conversationIDRes,
				&senderID,
				&senderName,
				&messageText,
				&isRead,
				&createdAt,
			)

			if err != nil {
				http.Error(
					w,
					`{"success":false,"message":"Failed to read messages"}`,
					http.StatusInternalServerError,
				)
				return
			}

			messages = append(
				messages,
				map[string]interface{}{
					"message_id":      messageID,
					"conversation_id": conversationIDRes,
					"sender_id":       senderID,
					"sender_name":     senderName.String,
					"message_text":    messageText,
					"is_read":         isRead,
					"is_mine":         senderID == user.UserID,
					"created_at":      createdAt,
				},
			)
		}

		if err := rows.Err(); err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to read messages"}`,
				http.StatusInternalServerError,
			)
			return
		}

		// =================================================
		// MARK OTHER USER'S MESSAGES AS READ
		// =================================================

		_, _ = db.Exec(`
			UPDATE messages
			SET is_read = 1
			WHERE conversation_id = ?
			AND sender_id != ?
		`,
			conversationID,
			user.UserID,
		)

		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":  true,
			"messages": messages,
		})
	}
}

// =====================================================
// SEND MESSAGE
// POST /api/messages/send
// =====================================================

func SendMessage(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodPost {
			http.Error(
				w,
				`{"success":false,"message":"Method not allowed"}`,
				http.StatusMethodNotAllowed,
			)
			return
		}

		user := middleware.CurrentUser(r)

		if user == nil {
			http.Error(
				w,
				`{"success":false,"message":"Please login first"}`,
				http.StatusUnauthorized,
			)
			return
		}

		var req SendMessageRequest

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Invalid request"}`,
				http.StatusBadRequest,
			)
			return
		}

		if req.ConversationID <= 0 {
			http.Error(
				w,
				`{"success":false,"message":"Invalid conversation ID"}`,
				http.StatusBadRequest,
			)
			return
		}

		messageText := strings.TrimSpace(req.MessageText)

		if messageText == "" {
			http.Error(
				w,
				`{"success":false,"message":"Message cannot be empty"}`,
				http.StatusBadRequest,
			)
			return
		}

		if len(messageText) > 5000 {
			http.Error(
				w,
				`{"success":false,"message":"Message is too long"}`,
				http.StatusBadRequest,
			)
			return
		}

		// =================================================
		// VERIFY CONVERSATION MEMBERSHIP
		// =================================================

		var buyerID int64
		var sellerID int64

		err := db.QueryRow(`
			SELECT buyer_id, seller_id
			FROM conversations
			WHERE conversation_id = ?
		`,
			req.ConversationID,
		).Scan(
			&buyerID,
			&sellerID,
		)

		if err != nil {
			if err == sql.ErrNoRows {
				http.Error(
					w,
					`{"success":false,"message":"Conversation not found"}`,
					http.StatusNotFound,
				)
				return
			}

			http.Error(
				w,
				`{"success":false,"message":"Failed to find conversation"}`,
				http.StatusInternalServerError,
			)
			return
		}

		if user.UserID != buyerID && user.UserID != sellerID {
			http.Error(
				w,
				`{"success":false,"message":"You are not part of this conversation"}`,
				http.StatusForbidden,
			)
			return
		}

		// =================================================
		// INSERT MESSAGE
		// =================================================

		result, err := db.Exec(`
			INSERT INTO messages
				(conversation_id, sender_id, message_text, is_read)
			VALUES (?, ?, ?, 0)
		`,
			req.ConversationID,
			user.UserID,
			messageText,
		)

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to send message"}`,
				http.StatusInternalServerError,
			)
			return
		}

		messageID, err := result.LastInsertId()

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Failed to get message ID"}`,
				http.StatusInternalServerError,
			)
			return
		}

		// =================================================
		// UPDATE CONVERSATION TIME
		// =================================================

		_, err = db.Exec(`
			UPDATE conversations
			SET updated_at = CURRENT_TIMESTAMP
			WHERE conversation_id = ?
		`,
			req.ConversationID,
		)

		if err != nil {
			http.Error(
				w,
				`{"success":false,"message":"Message sent but conversation update failed"}`,
				http.StatusInternalServerError,
			)
			return
		}

		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":         true,
			"message":         "Message sent successfully",
			"message_id":      messageID,
			"conversation_id": req.ConversationID,
		})
	}
}
