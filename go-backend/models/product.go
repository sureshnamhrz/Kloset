package models

import "time"

type Product struct {
	ProductID         int64     `json:"product_id"`
	SellerID          int64     `json:"seller_id"`
	ProductName       string    `json:"product_name"`
	Description       string    `json:"description"`
	Category          string    `json:"category"`
	Size              string    `json:"size"`
	ConditionStatus   string    `json:"condition_status"`
	Price             float64   `json:"price"`
	Image             string    `json:"image"`
	Status            string    `json:"status"`
	Brand             string    `json:"brand"`
	Location          string    `json:"location"`
	Gender            string    `json:"gender"`
	ExchangeAvailable bool      `json:"exchange_available"`
	ReturnsAccepted   bool      `json:"returns_accepted"`
	CreatedAt         time.Time `json:"created_at"`
	IsBoosted         int       `json:"is_boosted"`
	BoostStart        *string   `json:"boost_start"`
	BoostEnd          *string   `json:"boost_end"`
	SellerName        string    `json:"seller_name,omitempty"`
}

type ProductImage struct {
	ImageID   int    `json:"image_id"`
	Image     string `json:"image"`
	IsPrimary int    `json:"is_primary"`
}
