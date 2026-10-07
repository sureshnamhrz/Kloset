package models

// CartItem mirrors a row from `cart` joined with its product.
type CartItem struct {
	CartID          int64   `json:"cart_id"`
	BuyerID         int64   `json:"buyer_id"`
	ProductID       int64   `json:"product_id"`
	Quantity        int     `json:"quantity"`
	CreatedAt       string  `json:"created_at"`
	ProductName     string  `json:"product_name"`
	Description     string  `json:"description"`
	Category        string  `json:"category"`
	Size            string  `json:"size"`
	ConditionStatus string  `json:"condition_status"`
	Price           float64 `json:"price"`
	Image           string  `json:"image"`
	Status          string  `json:"status"`
}

// CartProduct is the lightweight product lookup used when adding to cart
// and when checking out.
type CartProduct struct {
	ProductID int64
	SellerID  int64
	Name      string
	Status    string
	Price     float64
}
