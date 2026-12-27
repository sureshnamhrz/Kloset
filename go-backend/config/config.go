package config

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"os"
)

// Config holds all runtime settings for the KLOSET Go backend.
type Config struct {
	Port          string
	DBHost        string
	DBPort        string
	DBUser        string
	DBPassword    string
	DBName        string
	AllowedOrigin string
	UploadDir     string
	CookieName    string
	SessionSecret string
	AdminEmail    string
	AdminPassword string

	// eSewa UAT settings
	EsewaProductCode string
	EsewaSecretKey   string
	EsewaPaymentURL  string
	EsewaSuccessURL  string
	EsewaFailureURL  string
}

// Load returns the configuration using defaults that match this project.
func Load() *Config {
	loadDotEnv(".env")

	return &Config{
		Port:       getEnv("KLOSET_PORT", "8080"),
		DBHost:     getEnv("KLOSET_DB_HOST", "localhost"),
		DBPort:     getEnv("KLOSET_DB_PORT", "3306"),
		DBUser:     getEnv("KLOSET_DB_USER", "root"),
		DBPassword: getEnv("KLOSET_DB_PASSWORD", ""),
		DBName:     getEnv("KLOSET_DB_NAME", "kloset_db"),

		AllowedOrigin: getEnv(
			"KLOSET_ORIGIN",
			"http://localhost:5173",
		),

		UploadDir: getEnv(
			"KLOSET_UPLOAD_DIR",
			"../uploads/products",
		),

		CookieName: "kloset_session",

		SessionSecret: sessionSecret(),
		AdminEmail:    getEnv("KLOSET_ADMIN_EMAIL", ""),
		AdminPassword: getEnv("KLOSET_ADMIN_PASSWORD", ""),

		// ---------------------------------------------------------
		// eSewa UAT / TEST configuration
		// ---------------------------------------------------------

		EsewaProductCode: getEnv(
			"KLOSET_ESEWA_PRODUCT_CODE",
			"EPAYTEST",
		),

		EsewaSecretKey: getEnv(
			"KLOSET_ESEWA_SECRET_KEY",
			"8gBm/:&EnhH.1/q",
		),

		EsewaPaymentURL: getEnv(
			"KLOSET_ESEWA_PAYMENT_URL",
			"https://rc-epay.esewa.com.np/api/epay/main/v2/form",
		),

		EsewaSuccessURL: getEnv(
			"KLOSET_ESEWA_SUCCESS_URL",
			"http://localhost:8080/api/payment/esewa/success",
		),

		EsewaFailureURL: getEnv(
			"KLOSET_ESEWA_FAILURE_URL",
			"http://localhost:8080/api/payment/esewa/failure",
		),
	}
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}

	return fallback
}

// sessionSecret never falls back to a value that is written in the source,
// because anyone who knew it could log in as any user.
func sessionSecret() string {
	if v := os.Getenv("KLOSET_SESSION_SECRET"); v != "" && v != "replace-with-a-long-random-string" {
		return v
	}
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		log.Fatalf("cannot create session secret: %v", err)
	}
	log.Println("KLOSET_SESSION_SECRET is not set: users will be logged out when the server restarts")
	return hex.EncodeToString(b)
}
