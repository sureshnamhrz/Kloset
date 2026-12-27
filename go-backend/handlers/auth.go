package handlers

import (
	"database/sql"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"golang.org/x/crypto/bcrypt"

	"kloset-backend/config"
	"kloset-backend/middleware"
	"kloset-backend/models"
	"kloset-backend/utils"
)

// ============================================================
// VALIDATION REGEX
// ============================================================

// Valid email format
var emailRegex = regexp.MustCompile(
	`^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$`,
)

// Name:
// - Must start with a letter
// - Can contain letters and spaces
// - Numbers and special characters are not allowed
var nameRegex = regexp.MustCompile(
	`^[A-Za-z][A-Za-z ]*$`,
)

// Phone:
// - Must start with 9
// - Must contain exactly 10 digits
// Example: 9841234567
var phoneRegex = regexp.MustCompile(
	`^9[0-9]{9}$`,
)

// ============================================================
// FORM PARSER
// ============================================================

// parseForm parses either multipart form data
// (what the React frontend sends)
// or a normal URL-encoded form body.
func parseForm(r *http.Request) error {
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		if err := r.ParseForm(); err != nil {
			return err
		}
	}

	return nil
}

// ============================================================
// REGISTER
// POST /api/register
// ============================================================

func Register(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		// Only POST requests are allowed
		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		// Parse form data
		if err := parseForm(r); err != nil {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid form data.",
			)
			return
		}

		// ========================================================
		// GET FORM VALUES
		// ========================================================

		name := strings.TrimSpace(r.FormValue("name"))
		email := strings.TrimSpace(
			strings.ToLower(r.FormValue("email")),
		)
		phone := strings.TrimSpace(r.FormValue("phone"))
		password := r.FormValue("password")
		role := strings.TrimSpace(
			strings.ToLower(r.FormValue("role")),
		)

		// ========================================================
		// REQUIRED FIELD VALIDATION
		// ========================================================

		if name == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Name is required.",
			)
			return
		}

		if email == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Email is required.",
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

		if password == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Password is required.",
			)
			return
		}

		if role == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Account type is required.",
			)
			return
		}

		// ========================================================
		// NAME VALIDATION
		// ========================================================

		if !nameRegex.MatchString(name) {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Name must start with a letter and can only contain letters and spaces.",
			)
			return
		}

		// ========================================================
		// EMAIL VALIDATION
		// ========================================================

		if !emailRegex.MatchString(email) {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Please enter a valid email address.",
			)
			return
		}

		// ========================================================
		// PHONE VALIDATION
		// ========================================================

		if !phoneRegex.MatchString(phone) {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Phone number must start with 9 and contain exactly 10 digits.",
			)
			return
		}

		// ========================================================
		// PASSWORD VALIDATION
		// ========================================================

		if len(password) < 8 {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Password must be at least 8 characters long.",
			)
			return
		}

		// ========================================================
		// ROLE VALIDATION
		// ========================================================

		if role != "buyer" && role != "seller" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid account type. Choose either Buyer or Seller.",
			)
			return
		}

		// ========================================================
		// DUPLICATE EMAIL CHECK
		// ========================================================

		var emailExists int

		err := db.QueryRow(
			"SELECT COUNT(*) FROM users WHERE email = ?",
			email,
		).Scan(&emailExists)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Something went wrong. Please try again.",
				err,
			)
			return
		}

		if emailExists > 0 {
			utils.Error(
				w,
				http.StatusConflict,
				"This email is already registered.",
			)
			return
		}

		// ========================================================
		// DUPLICATE PHONE CHECK
		// ========================================================

		var phoneExists int

		err = db.QueryRow(
			"SELECT COUNT(*) FROM users WHERE phone = ?",
			phone,
		).Scan(&phoneExists)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Something went wrong. Please try again.",
				err,
			)
			return
		}

		if phoneExists > 0 {
			utils.Error(
				w,
				http.StatusConflict,
				"This phone number is already registered.",
			)
			return
		}

		// ========================================================
		// HASH PASSWORD
		// ========================================================

		hashedPassword, err := bcrypt.GenerateFromPassword(
			[]byte(password),
			bcrypt.DefaultCost,
		)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Something went wrong. Please try again.",
				err,
			)
			return
		}

		// ========================================================
		// INSERT USER
		// ========================================================

		result, err := db.Exec(
			`INSERT INTO users
			(name, email, phone, password, role)
			VALUES (?, ?, ?, ?, ?)`,
			name,
			email,
			phone,
			string(hashedPassword),
			role,
		)

		if err != nil {
			utils.Error(
				w,
				http.StatusInternalServerError,
				"Something went wrong. Please try again.",
				err,
			)
			return
		}

		_ = result

		// ========================================================
		// SUCCESS
		// ========================================================

		utils.Success(
			w,
			http.StatusOK,
			"Account created successfully!",
		)
	}
}

// ============================================================
// LOGIN
// POST /api/login
// ============================================================

func Login(
	db *sql.DB,
	cfg *config.Config,
) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		// Only POST requests are allowed
		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		// Parse form data
		if err := parseForm(r); err != nil {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Invalid form data.",
			)
			return
		}

		// ========================================================
		// GET LOGIN VALUES
		// ========================================================

		email := strings.TrimSpace(
			strings.ToLower(r.FormValue("email")),
		)

		password := r.FormValue("password")

		// ========================================================
		// REQUIRED FIELD VALIDATION
		// ========================================================

		if email == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Email is required.",
			)
			return
		}

		if password == "" {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Password is required.",
			)
			return
		}

		// ========================================================
		// EMAIL FORMAT VALIDATION
		// ========================================================

		if !emailRegex.MatchString(email) {
			utils.Error(
				w,
				http.StatusBadRequest,
				"Please enter a valid email address.",
			)
			return
		}

		// ========================================================
		// GET USER
		// ========================================================

		user, err := models.GetUserByEmail(db, email)

		if err != nil {

			if errors.Is(err, sql.ErrNoRows) {
				utils.Error(
					w,
					http.StatusUnauthorized,
					"Invalid email or password.",
				)
				return
			}

			utils.Error(
				w,
				http.StatusInternalServerError,
				"Something went wrong. Please try again.",
				err,
			)
			return
		}

		// ========================================================
		// PASSWORD CHECK
		// ========================================================

		if bcrypt.CompareHashAndPassword(
			[]byte(user.Password),
			[]byte(password),
		) != nil {

			utils.Error(
				w,
				http.StatusUnauthorized,
				"Invalid email or password.",
			)
			return
		}

		if user.AccountStatus == "suspended" {
			utils.Error(w, http.StatusForbidden, "This account has been suspended. Contact KLOSET support.")
			return
		}

		// ========================================================
		// CREATE SESSION
		// ========================================================

		middleware.CreateSession(
			w,
			user,
			cfg,
		)

		// ========================================================
		// LOGIN RESPONSE
		// ========================================================

		utils.WriteJSON(
			w,
			http.StatusOK,
			map[string]interface{}{
				"success": true,
				"message": "Login successful.",
				"user_id": user.UserID,
				"name":    user.Name,
				"email":   user.Email,
				"role":    user.Role,
			},
		)
	}
}

// ============================================================
// LOGOUT
// POST /api/logout
// ============================================================

func Logout(cfg *config.Config) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			utils.Error(
				w,
				http.StatusMethodNotAllowed,
				"Invalid request method.",
			)
			return
		}

		middleware.ClearSession(
			w,
			cfg,
		)

		utils.Success(
			w,
			http.StatusOK,
			"Logged out.",
		)
	}
}

// ============================================================
// ME
// GET /api/me
// ============================================================

func Me(db *sql.DB) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		user := middleware.CurrentUser(r)

		utils.WriteJSON(
			w,
			http.StatusOK,
			map[string]interface{}{
				"success": true,
				"user":    user,
			},
		)
	}
}
