package models

import (
	"database/sql"
	"time"
)

// User mirrors the `users` table in kloset_db.
// Password is never serialized to JSON (json:"-").
type User struct {
	UserID             int64     `json:"user_id"`
	Name               string    `json:"name"`
	Email              string    `json:"email"`
	Phone              string    `json:"phone,omitempty"`
	Password           string    `json:"-"`
	Role               string    `json:"role"`
	CreatedAt          time.Time `json:"created_at"`
	SubscriptionStatus string    `json:"subscription_status"`
	SubscriptionPlan   string    `json:"subscription_plan"`
	SubscriptionStart  *string   `json:"subscription_start"`
	SubscriptionEnd    *string   `json:"subscription_end"`
	AccountStatus      string    `json:"account_status"`
}

// GetUserByID loads a single user by primary key.
func GetUserByID(db *sql.DB, userID int64) (*User, error) {
	row := db.QueryRow(`
		SELECT
			user_id, name, email, phone, password, role, created_at,
			subscription_status, subscription_plan, subscription_start, subscription_end, account_status
		FROM users
		WHERE user_id = ?
	`, userID)

	u := &User{}
	var (
		phone              sql.NullString
		subscriptionPlan   sql.NullString
		subscriptionStart  sql.NullString
		subscriptionEnd    sql.NullString
		subscriptionStatus string
	)

	err := row.Scan(
		&u.UserID, &u.Name, &u.Email, &phone, &u.Password, &u.Role, &u.CreatedAt,
		&subscriptionStatus, &subscriptionPlan, &subscriptionStart, &subscriptionEnd, &u.AccountStatus,
	)
	if err != nil {
		return nil, err
	}

	u.Phone = phone.String
	u.SubscriptionStatus = subscriptionStatus
	u.SubscriptionPlan = subscriptionPlan.String
	if subscriptionStart.Valid {
		u.SubscriptionStart = &subscriptionStart.String
	}
	if subscriptionEnd.Valid {
		u.SubscriptionEnd = &subscriptionEnd.String
	}

	return u, nil
}

// GetUserByEmail loads a user by their email address.
func GetUserByEmail(db *sql.DB, email string) (*User, error) {
	row := db.QueryRow(`
		SELECT
			user_id, name, email, phone, password, role, created_at,
			subscription_status, subscription_plan, subscription_start, subscription_end, account_status
		FROM users
		WHERE email = ?
	`, email)

	u := &User{}
	var (
		phone              sql.NullString
		subscriptionPlan   sql.NullString
		subscriptionStart  sql.NullString
		subscriptionEnd    sql.NullString
		subscriptionStatus string
	)

	err := row.Scan(
		&u.UserID, &u.Name, &u.Email, &phone, &u.Password, &u.Role, &u.CreatedAt,
		&subscriptionStatus, &subscriptionPlan, &subscriptionStart, &subscriptionEnd, &u.AccountStatus,
	)
	if err != nil {
		return nil, err
	}

	u.Phone = phone.String
	u.SubscriptionStatus = subscriptionStatus
	u.SubscriptionPlan = subscriptionPlan.String
	if subscriptionStart.Valid {
		u.SubscriptionStart = &subscriptionStart.String
	}
	if subscriptionEnd.Valid {
		u.SubscriptionEnd = &subscriptionEnd.String
	}

	return u, nil
}
