package main

import (
	"log"
	"net/http"

	"kloset-backend/config"
	"kloset-backend/handlers"
	"kloset-backend/middleware"
	"kloset-backend/utils"
)

func main() {
	cfg := config.Load()

	db, err := config.Connect(cfg)
	if err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	defer db.Close()

	if err := config.Migrate(db); err != nil {
		log.Fatalf("database setup failed: %v", err)
	}
	if err := config.EnsureAdmin(db, cfg); err != nil {
		log.Fatalf("admin setup failed: %v", err)
	}

	mux := http.NewServeMux()
	// eSewa payment
	mux.HandleFunc(
		"/api/payment/esewa/initiate",
		middleware.Authenticate(
			db,
			cfg,
			"buyer",
		)(handlers.InitiateEsewaPayment(db, cfg)),
	)

	mux.HandleFunc(
		"/api/payment/esewa/success",
		handlers.EsewaSuccess(db, cfg),
	)

	mux.HandleFunc(
		"/api/payment/esewa/failure",
		handlers.EsewaFailure(db, cfg),
	)
	// --- Health -------------------------------------------------------
	mux.HandleFunc("/api/health", func(w http.ResponseWriter, r *http.Request) {
		utils.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"success": true,
			"message": "KLOSET Go backend is running.",
		})
	})
	// Seller follows
	mux.HandleFunc(
		"/api/sellers/follow",
		middleware.Authenticate(db, cfg, "buyer")(handlers.FollowSeller(db)),
	)

	mux.HandleFunc(
		"/api/sellers/follow-status",
		middleware.Authenticate(db, cfg)(handlers.SellerFollowStatus(db)),
	)

	// Product offers
	mux.HandleFunc(
		"/api/offers",
		middleware.Authenticate(db, cfg)(handlers.ListOffers(db)),
	)

	mux.HandleFunc(
		"/api/offers/create",
		middleware.Authenticate(db, cfg, "buyer")(handlers.CreateOffer(db)),
	)

	mux.HandleFunc(
		"/api/offers/action",
		middleware.Authenticate(db, cfg, "seller")(handlers.UpdateOffer(db)),
	)

	// --- Authentication ----------------------------------------------
	mux.HandleFunc("/api/register", handlers.Register(db))
	mux.HandleFunc("/api/login", handlers.Login(db, cfg))
	mux.HandleFunc("/api/logout", handlers.Logout(cfg))
	mux.HandleFunc("/api/me", middleware.Authenticate(db, cfg)(handlers.Me(db)))

	// --- Products ----------------------------------------------------
	mux.HandleFunc("/api/products", handlers.ListProducts(db))
	mux.HandleFunc("/api/product-details", handlers.ProductDetails(db))
	mux.HandleFunc("/api/products/add", middleware.Authenticate(db, cfg, "seller")(handlers.AddProduct(db, cfg)))
	mux.HandleFunc("/api/products/update", middleware.Authenticate(db, cfg, "seller")(handlers.UpdateProduct(db, cfg)))
	mux.HandleFunc("/api/products/delete", middleware.Authenticate(db, cfg, "seller")(handlers.DeleteProduct(db, cfg)))
	mux.HandleFunc("/api/my-products", middleware.Authenticate(db, cfg, "seller")(handlers.MyProducts(db)))

	// --- Cart --------------------------------------------------------
	mux.HandleFunc("/api/cart/add", middleware.Authenticate(db, cfg, "buyer")(handlers.AddToCart(db)))
	mux.HandleFunc("/api/cart", middleware.Authenticate(db, cfg, "buyer")(handlers.GetCart(db)))
	mux.HandleFunc("/api/cart/remove", middleware.Authenticate(db, cfg, "buyer")(handlers.RemoveCartItem(db)))

	// --- Orders ------------------------------------------------------
	mux.HandleFunc("/api/orders/create", middleware.Authenticate(db, cfg, "buyer")(handlers.CreateOrder(db)))
	mux.HandleFunc("/api/orders", middleware.Authenticate(db, cfg, "buyer")(handlers.GetOrders(db)))
	mux.HandleFunc("/api/order", middleware.Authenticate(db, cfg, "buyer")(handlers.GetOrder(db)))

	// --- Messaging ---------------------------------------------------
	mux.HandleFunc("/api/conversations/create",
		middleware.Authenticate(db, cfg, "buyer")(handlers.CreateConversation(db)))

	mux.HandleFunc("/api/conversations",
		middleware.Authenticate(db, cfg)(handlers.ListConversations(db)))

	mux.HandleFunc("/api/messages",
		middleware.Authenticate(db, cfg)(handlers.GetMessages(db)))

	mux.HandleFunc("/api/messages/send",
		middleware.Authenticate(db, cfg)(handlers.SendMessage(db)))
	// --- Favorites -----------------------------------------------------
	mux.HandleFunc("/api/favorites", middleware.Authenticate(db, cfg, "buyer")(handlers.Favorites(db)))

	// --- Seller features ----------------------------------------------
	mux.HandleFunc("/api/subscribe", middleware.Authenticate(db, cfg, "seller")(handlers.Subscribe(db)))
	mux.HandleFunc("/api/products/boost", middleware.Authenticate(db, cfg, "seller")(handlers.BoostProduct(db)))

	// --- Buyer, seller and admin extras ------------------------------
	auth := func(roles ...string) func(http.HandlerFunc) http.HandlerFunc {
		return middleware.Authenticate(db, cfg, roles...)
	}
	mux.HandleFunc("/api/account", auth()(handlers.Account(db)))
	mux.HandleFunc("/api/shop", handlers.Shop(db))
	mux.HandleFunc("/api/reports", auth("buyer", "seller")(handlers.ReportListing(db)))
	mux.HandleFunc("/api/reviews", auth("buyer")(handlers.AddReview(db)))
	mux.HandleFunc("/api/orders/action", auth("buyer")(handlers.BuyerOrderAction(db)))
	mux.HandleFunc("/api/seller/orders", auth("seller")(handlers.SellerOrders(db)))
	mux.HandleFunc("/api/seller/orders/update", auth("seller")(handlers.UpdateSale(db)))
	mux.HandleFunc("/api/admin", auth("admin")(handlers.AdminView(db)))
	mux.HandleFunc("/api/admin/action", auth("admin")(handlers.AdminAction(db)))

	// --- Uploaded product images -------------------------------------
	mux.Handle("/uploads/products/", http.StripPrefix("/uploads/products/",
		http.FileServer(http.Dir(cfg.UploadDir))))

	addr := "0.0.0.0:" + cfg.Port
	log.Printf("KLOSET Go backend listening on http://localhost:%s", cfg.Port)
	log.Printf("Upload directory: %s", cfg.UploadDir)

	if err := http.ListenAndServe(addr, middleware.CORS(cfg.AllowedOrigin, mux)); err != nil {
		log.Fatalf("server failed: %v", err)
	}
}
