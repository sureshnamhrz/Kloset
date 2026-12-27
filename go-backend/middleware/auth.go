package middleware

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"kloset-backend/config"
	"kloset-backend/models"
	"kloset-backend/utils"
)

type contextKey string

// UserContextKey is used to store the logged-in user inside the request
// context after authentication succeeds.
const UserContextKey contextKey = "user"

// Session is the payload that is signed and stored in the cookie.
type Session struct {
	UserID    int64  `json:"uid"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	ExpiresAt int64  `json:"exp"`
}

const sessionDuration = 24 * time.Hour

// CreateSession signs a session cookie for the user and sets it on the
// response. The cookie is HttpOnly and SameSite=Lax so it is sent to the
// API on http://localhost:8080 from the frontend on http://localhost:5173.
func CreateSession(w http.ResponseWriter, u *models.User, cfg *config.Config) {
	sess := Session{
		UserID:    u.UserID,
		Name:      u.Name,
		Email:     u.Email,
		Role:      u.Role,
		ExpiresAt: time.Now().Add(sessionDuration).Unix(),
	}

	http.SetCookie(w, &http.Cookie{
		Name:     cfg.CookieName,
		Value:    signSession(sess, cfg.SessionSecret),
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(sessionDuration.Seconds()),
	})
}

// ClearSession invalidates the client-side session cookie.
func ClearSession(w http.ResponseWriter, cfg *config.Config) {
	http.SetCookie(w, &http.Cookie{
		Name:     cfg.CookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

// sessionFromRequest reads, verifies and parses the session cookie.
func sessionFromRequest(r *http.Request, cfg *config.Config) (*Session, error) {
	token, err := r.Cookie(cfg.CookieName)
	if err != nil {
		return nil, errors.New("session cookie missing")
	}

	sess, err := parseSession(token.Value, cfg.SessionSecret)
	if err != nil {
		return nil, err
	}

	if sess.ExpiresAt < time.Now().Unix() {
		return nil, errors.New("session expired")
	}

	return sess, nil
}

// signSession serializes the session and signs it with HMAC-SHA256.
func signSession(s Session, secret string) string {
	payload, _ := json.Marshal(s)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(payload)
	return base64.URLEncoding.EncodeToString(payload) + "." + hex.EncodeToString(mac.Sum(nil))
}

// parseSession verifies the HMAC signature before trusting any field.
func parseSession(token, secret string) (*Session, error) {
	parts := strings.SplitN(token, ".", 2)
	if len(parts) != 2 {
		return nil, errors.New("invalid session token")
	}

	payload, err := base64.URLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, errors.New("invalid session payload")
	}

	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(payload)
	expected := hex.EncodeToString(mac.Sum(nil))

	if !hmac.Equal([]byte(parts[1]), []byte(expected)) {
		return nil, errors.New("session signature mismatch")
	}

	var sess Session
	if err := json.Unmarshal(payload, &sess); err != nil {
		return nil, errors.New("invalid session data")
	}

	return &sess, nil
}

// Authenticate is a middleware that requires a valid session. When one or
// more allowedRoles are given, the logged-in user's role must match one of
// them. The freshest user data is always reloaded from the database so role
// changes and subscription changes apply immediately.
func Authenticate(db *sql.DB, cfg *config.Config, allowedRoles ...string) func(http.HandlerFunc) http.HandlerFunc {
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			sess, err := sessionFromRequest(r, cfg)
			if err != nil {
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]interface{}{
					"success":        false,
					"login_required": true,
					"message":        "Please login first.",
				})
				return
			}

			user, err := models.GetUserByID(db, sess.UserID)
			if err != nil {
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]interface{}{
					"success":        false,
					"login_required": true,
					"message":        "Please login first.",
				})
				return
			}

			if user.AccountStatus == "suspended" {
				ClearSession(w, cfg)
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]interface{}{
					"success":        false,
					"login_required": true,
					"message":        "This account has been suspended.",
				})
				return
			}

			if len(allowedRoles) > 0 {
				ok := false
				for _, role := range allowedRoles {
					if user.Role == role {
						ok = true
						break
					}
				}
				if !ok {
					utils.Error(w, http.StatusForbidden, "Access denied.")
					return
				}
			}

			ctx := context.WithValue(r.Context(), UserContextKey, user)
			next(w, r.WithContext(ctx))
		}
	}
}

// CurrentUser returns the authenticated user stored in the request context.
func CurrentUser(r *http.Request) *models.User {
	u, _ := r.Context().Value(UserContextKey).(*models.User)
	return u
}
