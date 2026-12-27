package models

// Order mirrors a row from `orders`.
type Order struct {
	OrderID         int64       `json:"order_id"`
	BuyerID         int64       `json:"buyer_id"`
	TotalAmount     float64     `json:"total_amount"`
	DeliveryAddress string      `json:"delivery_address"`
	Phone           string      `json:"phone"`
	Status          string      `json:"status"`
	PaymentStatus   string      `json:"payment_status"`
	PaymentMethod   string      `json:"payment_method"`
	TransactionUUID string      `json:"transaction_uuid,omitempty"`
	TransactionCode string      `json:"transaction_code,omitempty"`
	CreatedAt       string      `json:"created_at"`
	Items           []OrderItem `json:"items,omitempty"`
}

// OrderItem mirrors a row from `order_items` joined with its product.
type OrderItem struct {
	OrderItemID     int64   `json:"order_item_id"`
	OrderID         int64   `json:"order_id"`
	ProductID       int64   `json:"product_id"`
	SellerID        int64   `json:"seller_id"`
	Quantity        int     `json:"quantity"`
	Price           float64 `json:"price"`
	ProductName     string  `json:"product_name"`
	Image           string  `json:"image"`
	Size            string  `json:"size"`
	ConditionStatus string  `json:"condition_status"`
	FulfilStatus    string  `json:"fulfil_status"`
	Reviewed        int     `json:"reviewed"`
}
