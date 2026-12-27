package config

import (
	"database/sql"
	"fmt"
	"log"
	"strings"

	"golang.org/x/crypto/bcrypt"
)

var tables = []string{
	`CREATE TABLE IF NOT EXISTS users (
		user_id INT AUTO_INCREMENT PRIMARY KEY,
		name VARCHAR(100) NOT NULL,
		email VARCHAR(190) NOT NULL UNIQUE,
		phone VARCHAR(20) NULL,
		password VARCHAR(255) NOT NULL,
		role VARCHAR(20) NOT NULL DEFAULT 'buyer',
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		subscription_status VARCHAR(20) NOT NULL DEFAULT 'inactive',
		subscription_plan VARCHAR(20) NULL,
		subscription_start DATE NULL,
		subscription_end DATE NULL
	)`,
	`CREATE TABLE IF NOT EXISTS products (
		product_id INT AUTO_INCREMENT PRIMARY KEY,
		seller_id INT NOT NULL,
		product_name VARCHAR(150) NOT NULL,
		description TEXT NOT NULL,
		category VARCHAR(50) NOT NULL,
		size VARCHAR(30) NOT NULL,
		condition_status VARCHAR(50) NOT NULL,
		price DECIMAL(10,2) NOT NULL,
		image VARCHAR(255) NOT NULL DEFAULT '',
		status VARCHAR(30) NOT NULL DEFAULT 'available',
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		is_boosted TINYINT NOT NULL DEFAULT 0,
		boost_start DATETIME NULL,
		boost_end DATETIME NULL,
		KEY (seller_id), KEY (status)
	)`,
	`CREATE TABLE IF NOT EXISTS product_images (
		image_id INT AUTO_INCREMENT PRIMARY KEY,
		product_id INT NOT NULL,
		image VARCHAR(255) NOT NULL,
		is_primary TINYINT NOT NULL DEFAULT 0,
		KEY (product_id)
	)`,
	`CREATE TABLE IF NOT EXISTS cart (
		cart_id INT AUTO_INCREMENT PRIMARY KEY,
		buyer_id INT NOT NULL,
		product_id INT NOT NULL,
		quantity INT NOT NULL DEFAULT 1,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (buyer_id)
	)`,
	`CREATE TABLE IF NOT EXISTS favorites (
		favorite_id INT AUTO_INCREMENT PRIMARY KEY,
		buyer_id INT NOT NULL,
		product_id INT NOT NULL,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (buyer_id)
	)`,
	`CREATE TABLE IF NOT EXISTS orders (
		order_id INT AUTO_INCREMENT PRIMARY KEY,
		buyer_id INT NOT NULL,
		total_amount DECIMAL(10,2) NOT NULL,
		delivery_address VARCHAR(500) NOT NULL,
		phone VARCHAR(20) NOT NULL,
		status VARCHAR(30) NOT NULL DEFAULT 'pending',
		payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
		payment_method VARCHAR(20) NOT NULL DEFAULT 'cod',
		transaction_uuid VARCHAR(100) NULL,
		transaction_code VARCHAR(100) NULL,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (buyer_id), KEY (transaction_uuid)
	)`,
	`CREATE TABLE IF NOT EXISTS order_items (
		order_item_id INT AUTO_INCREMENT PRIMARY KEY,
		order_id INT NOT NULL,
		product_id INT NOT NULL,
		seller_id INT NOT NULL,
		quantity INT NOT NULL DEFAULT 1,
		price DECIMAL(10,2) NOT NULL,
		fulfil_status VARCHAR(20) NOT NULL DEFAULT 'pending',
		KEY (order_id), KEY (seller_id)
	)`,
	`CREATE TABLE IF NOT EXISTS conversations (
		conversation_id INT AUTO_INCREMENT PRIMARY KEY,
		buyer_id INT NOT NULL,
		seller_id INT NOT NULL,
		product_id INT NULL,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (buyer_id), KEY (seller_id)
	)`,
	`CREATE TABLE IF NOT EXISTS messages (
		message_id INT AUTO_INCREMENT PRIMARY KEY,
		conversation_id INT NOT NULL,
		sender_id INT NOT NULL,
		message_text TEXT NOT NULL,
		is_read TINYINT(1) NOT NULL DEFAULT 0,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (conversation_id)
	)`,
	`CREATE TABLE IF NOT EXISTS reviews (
		review_id INT AUTO_INCREMENT PRIMARY KEY,
		order_item_id INT NOT NULL UNIQUE,
		buyer_id INT NOT NULL,
		seller_id INT NOT NULL,
		rating INT NOT NULL,
		comment VARCHAR(500) NOT NULL DEFAULT '',
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (seller_id)
	)`,
	`CREATE TABLE IF NOT EXISTS reports (
		report_id INT AUTO_INCREMENT PRIMARY KEY,
		reporter_id INT NOT NULL,
		product_id INT NOT NULL,
		reason VARCHAR(500) NOT NULL,
		status VARCHAR(20) NOT NULL DEFAULT 'open',
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		KEY (status)
	)`,
	`CREATE TABLE IF NOT EXISTS seller_followers (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    buyer_id INT NOT NULL,
    seller_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_follow (buyer_id, seller_id),
    INDEX idx_seller_followers (seller_id),
    INDEX idx_buyer_following (buyer_id)
)`,
	`CREATE TABLE IF NOT EXISTS product_offers (
    offer_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    buyer_id INT NOT NULL,
    seller_id INT NOT NULL,
    offer_price DECIMAL(10,2) NOT NULL,
    counter_price DECIMAL(10,2) DEFAULT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_offer_buyer (buyer_id),
    INDEX idx_offer_seller (seller_id),
    INDEX idx_offer_product (product_id)
)`,
}

// Columns added on top of the original database.
var newColumns = []struct{ table, column, definition string }{
	{"users", "account_status", "VARCHAR(20) NOT NULL DEFAULT 'active'"},
	{"users", "location", "VARCHAR(100) NOT NULL DEFAULT ''"},
	{"users", "bio", "VARCHAR(500) NOT NULL DEFAULT ''"},
	{"products", "brand", "VARCHAR(80) NOT NULL DEFAULT ''"},
	{"products", "location", "VARCHAR(100) NOT NULL DEFAULT ''"},

	{"order_items", "fulfil_status", "VARCHAR(20) NOT NULL DEFAULT 'pending'"},
	{"products", "gender", "VARCHAR(20) NOT NULL DEFAULT 'Women'"},
	{"products", "exchange_available", "TINYINT(1) NOT NULL DEFAULT 0"},
	{"products", "returns_accepted", "TINYINT(1) NOT NULL DEFAULT 0"},
}

// ENUM columns cannot hold the new values (admin, reserved, shipped...),
// so they are widened to VARCHAR. Existing values are kept.
var widen = []struct{ table, column, fallback string }{
	{"users", "role", "buyer"},
	{"products", "status", "available"},
	{"orders", "status", "pending"},
	{"orders", "payment_status", "unpaid"},
	{"orders", "payment_method", "cod"},
}

// Migrate creates any missing tables and columns. It never drops data.
func Migrate(db *sql.DB) error {
	for _, q := range tables {
		if _, err := db.Exec(q); err != nil {
			return fmt.Errorf("create table: %w", err)
		}
	}

	for _, c := range newColumns {
		var n int
		err := db.QueryRow(`SELECT COUNT(*) FROM information_schema.columns
			WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
			c.table, c.column).Scan(&n)
		if err != nil {
			return fmt.Errorf("inspect %s.%s: %w", c.table, c.column, err)
		}
		if n == 0 {
			q := fmt.Sprintf("ALTER TABLE %s ADD COLUMN %s %s", c.table, c.column, c.definition)
			if _, err := db.Exec(q); err != nil {
				return fmt.Errorf("add %s.%s: %w", c.table, c.column, err)
			}
			log.Printf("database: added %s.%s", c.table, c.column)
		}
	}

	for _, c := range widen {
		var dataType string
		err := db.QueryRow(`SELECT data_type FROM information_schema.columns
			WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
			c.table, c.column).Scan(&dataType)
		if err != nil {
			return fmt.Errorf("inspect %s.%s: %w", c.table, c.column, err)
		}
		if strings.EqualFold(dataType, "enum") {
			q := fmt.Sprintf("ALTER TABLE %s MODIFY %s VARCHAR(30) NULL DEFAULT '%s'", c.table, c.column, c.fallback)
			if _, err := db.Exec(q); err != nil {
				return fmt.Errorf("widen %s.%s: %w", c.table, c.column, err)
			}
		}
	}

	return nil
}

// EnsureAdmin creates the admin account named in the configuration.
func EnsureAdmin(db *sql.DB, cfg *Config) error {
	email := strings.ToLower(strings.TrimSpace(cfg.AdminEmail))
	if email == "" || cfg.AdminPassword == "" || cfg.AdminPassword == "choose-a-strong-password" {
		log.Println("admin: set KLOSET_ADMIN_EMAIL and KLOSET_ADMIN_PASSWORD in .env to create the admin account")
		return nil
	}

	var role string
	err := db.QueryRow("SELECT role FROM users WHERE email = ?", email).Scan(&role)
	if err == nil {
		if role != "admin" {
			log.Printf("admin: %s already belongs to a %s account; use a different email", email, role)
		}
		return nil
	}
	if err != sql.ErrNoRows {
		return err
	}
	if len(cfg.AdminPassword) < 8 {
		log.Println("admin: KLOSET_ADMIN_PASSWORD must be at least 8 characters")
		return nil
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(cfg.AdminPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_, err = db.Exec("INSERT INTO users (name, email, phone, password, role) VALUES ('Administrator', ?, '', ?, 'admin')",
		email, string(hash))
	if err == nil {
		log.Printf("admin: created account %s", email)
	}
	return err
}
