import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";
import "./Checkout.css";

function Checkout() {
  const navigate = useNavigate();
  const { productId } = useParams();

  const [items, setItems] = useState([]);
  const [product, setProduct] = useState(null);

  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("esewa");

  const [loading, setLoading] = useState(true);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState("");

  // If productId exists → Buy Now
  // If productId does not exist → Cart Checkout
  const isBuyNow = Boolean(productId);

  // ============================================================
  // LOAD CHECKOUT DATA
  // ============================================================

  useEffect(() => {
    setLoading(true);
    setError("");

    // ==========================================================
    // BUY NOW
    // ==========================================================

    if (isBuyNow) {
      fetch(`${API_URL}/product-details?id=${productId}`, {
        credentials: "include",
      })
        .then(async (response) => {
          const data = await response.json();

          console.log("Buy Now response:", data);

          if (!response.ok || !data.success) {
            throw new Error(
              data.message || "Product not found."
            );
          }

          setProduct(data.product);
          setItems([]);
          setLoading(false);
        })
        .catch((err) => {
          console.error("Product loading error:", err);

          setError(
            err.message || "Unable to connect to the server."
          );

          setLoading(false);
        });

      return;
    }

    // ==========================================================
    // CART CHECKOUT
    // ==========================================================

    fetch(`${API_URL}/cart`, {
      method: "GET",
      credentials: "include",
    })
      .then(async (response) => {
        const data = await response.json();

        console.log("Checkout cart response:", data);

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to load the cart."
          );
        }

        // IMPORTANT:
        // Backend returns { success: true, items: [...] }
        setItems(Array.isArray(data.items) ? data.items : []);

        setProduct(null);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Cart loading error:", err);

        setItems([]);

        setError(
          err.message || "Unable to connect to the server."
        );

        setLoading(false);
      });
  }, [isBuyNow, productId]);

  // ============================================================
  // CALCULATE TOTAL
  // ============================================================

  const total = isBuyNow
    ? product
      ? Number(product.price || 0)
      : 0
    : items.reduce(
        (sum, item) => sum + Number(item.price || 0),
        0
      );

  // ============================================================
  // VALIDATE PHONE
  // ============================================================

  const validatePhone = () => {
    const cleanPhone = phone.trim();

    return /^9[0-9]{9}$/.test(cleanPhone);
  };

  // ============================================================
  // PLACE ORDER
  // ============================================================

  const placeOrder = async () => {
    setError("");

    // Address validation
    if (!address.trim()) {
      setError("Please enter your delivery address.");
      return;
    }

    // Phone validation
    if (!phone.trim()) {
      setError("Please enter your phone number.");
      return;
    }

    if (!validatePhone()) {
      setError(
        "Please enter a valid 10-digit Nepal phone number starting with 9."
      );
      return;
    }

    // Cart validation
    if (!isBuyNow && items.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    // Buy Now validation
    if (isBuyNow && !product) {
      setError("Product information is unavailable.");
      return;
    }

    setPlacingOrder(true);

    try {
      const body = {
        delivery_address: address.trim(),
        phone: phone.trim(),
        payment_method: paymentMethod,
      };

      // Only send product_id for Buy Now
      if (isBuyNow) {
        body.product_id = Number(productId);
      }

      console.log("Creating order:", body);

      const response = await fetch(
        `${API_URL}/orders/create`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(body),
        }
      );

      const data = await response.json();

      console.log("Order response:", data);

      if (data.login_required) {
        navigate("/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to create order."
        );
      }

      // ========================================================
      // CASH ON DELIVERY
      // ========================================================

      if (paymentMethod === "cod") {
        alert(
          `Order placed successfully! 🎉\n\nOrder ID: #${
            data.order_id
          }\nTotal: NPR ${Number(
            data.total_amount
          ).toLocaleString()}`
        );

        navigate("/my-orders");
        return;
      }

      // ========================================================
      // ESEWA
      // ========================================================

      if (paymentMethod === "esewa") {
        navigate(
          `/payment/esewa?order_id=${
            data.order_id
          }&transaction_uuid=${encodeURIComponent(
            data.transaction_uuid || ""
          )}`
        );

        return;
      }
    } catch (err) {
      console.error("Order error:", err);

      setError(
        err.message || "Unable to place your order."
      );
    } finally {
      setPlacingOrder(false);
    }
  };

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="checkout-page">
        <div className="checkout-loading">
          <div className="checkout-spinner"></div>

          <h2>Loading checkout...</h2>
        </div>
      </div>
    );
  }

  // ============================================================
  // BUY NOW ERROR
  // ============================================================

  if (error && isBuyNow && !product) {
    return (
      <div className="checkout-page">
        <div className="checkout-error">
          <h2>Something went wrong</h2>

          <p>{error}</p>

          <button
            onClick={() => navigate("/marketplace")}
            className="back-marketplace-button"
          >
            Back to Marketplace
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // EMPTY CART
  // ============================================================

  if (!isBuyNow && items.length === 0) {
    return (
      <div className="checkout-page">
        <h1>Checkout</h1>

        <div className="empty-checkout">
          <div className="empty-checkout-icon">
            🛒
          </div>

          <h2>Your cart is empty</h2>

          <p>
            Add an item to your cart before checking out.
          </p>

          <button
            onClick={() => navigate("/marketplace")}
            className="back-marketplace-button"
          >
            Browse Marketplace
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // SUMMARY ITEMS
  // ============================================================

  const summaryItems = isBuyNow
    ? product
      ? [
          {
            key: product.product_id,
            product_id: product.product_id,
            product_name: product.product_name,
            price: Number(product.price || 0),
            image: product.image,
            size: product.size,
          },
        ]
      : []
    : items;

  // ============================================================
  // CHECKOUT UI
  // ============================================================

  return (
    <div className="checkout-page">

      {/* ======================================================
          HEADER
      ====================================================== */}

      <div className="checkout-heading">
        <span>SECURE CHECKOUT</span>

        <h1>
          {isBuyNow ? "Buy Now" : "Checkout"}
        </h1>

        <p>
          Complete your delivery and payment
          information below.
        </p>
      </div>

      {/* ======================================================
          ERROR MESSAGE
      ====================================================== */}

      {error && (
        <div className="checkout-error-message">
          <span>⚠</span>

          <p>{error}</p>
        </div>
      )}

      <div className="checkout-container">

        {/* ====================================================
            DELIVERY INFORMATION
        ==================================================== */}

        <div className="checkout-section">

          <div className="checkout-section-heading">
            <span>01</span>

            <div>
              <h2>Delivery Information</h2>

              <p>
                Where should we deliver your order?
              </p>
            </div>
          </div>

          {/* ADDRESS */}

          <div className="checkout-field">
            <label htmlFor="address">
              Delivery Address
            </label>

            <textarea
              id="address"
              value={address}
              onChange={(e) =>
                setAddress(e.target.value)
              }
              placeholder="Enter your complete delivery address"
              rows={4}
              disabled={placingOrder}
            />
          </div>

          {/* PHONE */}

          <div className="checkout-field">
            <label htmlFor="phone">
              Phone Number
            </label>

            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) =>
                setPhone(
                  e.target.value.replace(
                    /[^0-9]/g,
                    ""
                  )
                )
              }
              placeholder="98XXXXXXXX"
              maxLength={10}
              disabled={placingOrder}
            />

            <small>
              Enter your 10-digit Nepal mobile number.
            </small>
          </div>

          {/* ==================================================
              PAYMENT METHOD
          ================================================== */}

          <div className="checkout-section-heading payment-heading">
            <span>02</span>

            <div>
              <h2>Payment Method</h2>

              <p>
                Choose how you would like to pay.
              </p>
            </div>
          </div>

          <div className="payment-methods">

            {/* ESEWA */}

            <label
              className={`payment-option ${
                paymentMethod === "esewa"
                  ? "selected"
                  : ""
              }`}
            >
              <input
                type="radio"
                name="payment"
                value="esewa"
                checked={
                  paymentMethod === "esewa"
                }
                onChange={() =>
                  setPaymentMethod("esewa")
                }
                disabled={placingOrder}
              />

              <div className="payment-option-icon esewa-icon">
                eS
              </div>

              <div className="payment-option-content">
                <strong>eSewa</strong>

                <span>
                  Pay securely through eSewa
                </span>
              </div>

              <div className="payment-option-check">
                {paymentMethod === "esewa"
                  ? "✓"
                  : ""}
              </div>
            </label>

            {/* CASH ON DELIVERY */}

            <label
              className={`payment-option ${
                paymentMethod === "cod"
                  ? "selected"
                  : ""
              }`}
            >
              <input
                type="radio"
                name="payment"
                value="cod"
                checked={
                  paymentMethod === "cod"
                }
                onChange={() =>
                  setPaymentMethod("cod")
                }
                disabled={placingOrder}
              />

              <div className="payment-option-icon cod-icon">
                💵
              </div>

              <div className="payment-option-content">
                <strong>
                  Cash on Delivery
                </strong>

                <span>
                  Pay when your order is delivered
                </span>
              </div>

              <div className="payment-option-check">
                {paymentMethod === "cod"
                  ? "✓"
                  : ""}
              </div>
            </label>

          </div>
        </div>

        {/* ====================================================
            ORDER SUMMARY
        ==================================================== */}

        <div className="checkout-summary">

          <div className="checkout-summary-heading">
            <span>03</span>

            <div>
              <h2>Order Summary</h2>

              <p>
                {summaryItems.length}{" "}
                {summaryItems.length === 1
                  ? "item"
                  : "items"}
              </p>
            </div>
          </div>

          {/* ==================================================
              ITEMS
          ================================================== */}

          <div className="checkout-items">

            {summaryItems.map((item) => (
              <div
                className="checkout-item"
                key={
                  item.key ??
                  item.cart_id ??
                  item.product_id
                }
              >

                {/* IMAGE */}

                <div className="checkout-item-image">
                  {item.image ? (
                    <img
                      src={
                        item.image.startsWith("http")
                          ? item.image
                          : `${IMAGE_URL}/${item.image}`
                      }
                      alt={item.product_name}
                    />
                  ) : (
                    <span>👗</span>
                  )}
                </div>

                {/* INFO */}

                <div className="checkout-item-info">
                  <strong>
                    {item.product_name}
                  </strong>

                  {item.size && (
                    <span>
                      Size: {item.size}
                    </span>
                  )}
                </div>

                {/* PRICE */}

                <strong>
                  NPR{" "}
                  {Number(
                    item.price || 0
                  ).toLocaleString()}
                </strong>

              </div>
            ))}

          </div>

          {/* ==================================================
              PRICE BREAKDOWN
          ================================================== */}

          <div className="checkout-price-breakdown">

            <div>
              <span>Subtotal</span>

              <span>
                NPR{" "}
                {total.toLocaleString()}
              </span>
            </div>

            <div>
              <span>Delivery</span>

              <span>Free</span>
            </div>

          </div>

          {/* ==================================================
              TOTAL
          ================================================== */}

          <div className="checkout-total">

            <span>Total</span>

            <strong>
              NPR{" "}
              {total.toLocaleString()}
            </strong>

          </div>

          {/* ==================================================
              PLACE ORDER
          ================================================== */}

          <button
            className="place-order-button"
            onClick={placeOrder}
            disabled={placingOrder}
          >
            {placingOrder
              ? "Processing..."
              : paymentMethod === "esewa"
              ? "Continue to eSewa →"
              : "Place Order →"}
          </button>

          {/* ==================================================
              BACK BUTTON
          ================================================== */}

          <button
            className="back-cart-button"
            onClick={() =>
              navigate(
                isBuyNow
                  ? "/marketplace"
                  : "/cart"
              )
            }
            disabled={placingOrder}
          >
            {isBuyNow
              ? "← Back to Marketplace"
              : "← Back to Cart"}
          </button>

          {/* ==================================================
              SECURITY
          ================================================== */}

          <div className="checkout-security">
            <span>🔒</span>

            <p>
              Your information is securely
              processed by KLOSET.
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}

export default Checkout;