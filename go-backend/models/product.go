package models

import "time"

// Product mirrors the `products` table.
type Product struct {
	ProductID       int64     `json:"product_id"`
	SellerID        int64     `json:"seller_id"`
	ProductName     string    `json:"product_name"`
	Description     string    `json:"description"`
	Category        string    `json:"category"`
	Size            string    `json:"size"`
	ConditionStatus string    `json:"condition_status"`
	Price           float64   `json:"price"`
	Image           string    `json:"image"`
	Status          string    `json:"status"`
	CreatedAt       time.Time `json:"created_at"`
	IsBoosted       int       `json:"is_boosted"`
	BoostStart      *string   `json:"boost_start"`
	BoostEnd        *string   `json:"boost_end"`
	SellerName      string    `json:"seller_name,omitempty"`
}

// ProductImage mirrors a row in `product_images`.
type ProductImage struct {
	ImageID   int    `json:"image_id"`
	Image     string `json:"image"`
	IsPrimary int    `json:"is_primary"`
}
