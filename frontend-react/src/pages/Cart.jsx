import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";

import "./Cart.css";

function Cart() {
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  // =====================================================
  // GET LOGGED-IN USER
  // =====================================================

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const buyerId = user?.user_id;

  // =====================================================
  // LOAD CART
  // =====================================================

  const loadCart = () => {
    if (!buyerId) {
      setCart([]);
      setError("Please login to view your cart.");
      setLoading(false);
      return;
    }

    setLoading(true);

    fetch(`${API_URL}/cart`, {
      method: "GET",
      credentials: "include",
    })
      .then(async (response) => {
        const data = await response.json();

        console.log("Cart response:", data);

        if (!response.ok) {
          throw new Error(data.message || "Unable to load cart.");
        }

        return data;
      })
      .then((data) => {
        if (data.success) {
          setCart(Array.isArray(data.items) ? data.items : []);
          setError("");
        } else {
          setCart([]);
          setError(data.message || "Unable to load cart.");
        }

        setLoading(false);
      })
      .catch((error) => {
        console.error("Cart error:", error);

        setCart([]);
        setError(error.message || "Unable to connect to the server.");
        setLoading(false);
      });
  };

  useEffect(() => {
    loadCart();
  }, [buyerId]);

  // =====================================================
  // REMOVE ITEM
  // =====================================================

  const removeItem = (cartId) => {
    fetch(`${API_URL}/cart/remove`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        cart_id: cartId,
      }),
    })
      .then(async (response) => {
        const data = await response.json();

        console.log("Remove response:", data);

        if (!response.ok) {
          throw new Error(data.message || "Unable to remove item.");
        }

        return data;
      })
      .then((data) => {
        if (data.success) {
          loadCart();
        } else {
          alert(data.message || "Unable to remove item.");
        }
      })
      .catch((error) => {
        console.error("Remove error:", error);
        alert(error.message || "Unable to remove item.");
      });
  };

  // =====================================================
  // GO TO CHECKOUT
  // =====================================================

  const handleCheckout = () => {
    navigate("/checkout");
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="cart-page">
        <h2>Loading cart...</h2>
      </div>
    );
  }

  // =====================================================
  // NOT LOGGED IN
  // =====================================================

  if (!buyerId) {
    return (
      <div className="cart-page">
        <h1>My Cart 🛒</h1>

        <p>Please login to view your cart.</p>

        <button
          className="checkout-button"
          onClick={() => navigate("/login")}
        >
          Login
        </button>
      </div>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error && cart.length === 0) {
    return (
      <div className="cart-page">
        <h1>My Cart 🛒</h1>

        <p>{error}</p>

        <button
          className="checkout-button"
          onClick={() => navigate("/marketplace")}
        >
          Go to Marketplace
        </button>
      </div>
    );
  }

  // =====================================================
  // EMPTY CART
  // =====================================================

  if (cart.length === 0) {
    return (
      <div className="cart-page">
        <h1>My Cart 🛒</h1>

        <p>Your cart is empty.</p>

        <button
          className="checkout-button"
          onClick={() => navigate("/marketplace")}
        >
          Browse Marketplace
        </button>
      </div>
    );
  }

  // =====================================================
  // CALCULATE TOTAL
  // =====================================================

  const total = cart.reduce(
    (sum, item) => sum + Number(item.price || 0),
    0
  );

  // =====================================================
  // CART PAGE
  // =====================================================

  return (
    <div className="cart-page">
      <h1>My Cart 🛒</h1>

      <div className="cart-container">

        {/* =================================================
            CART ITEMS
        ================================================= */}

        <div className="cart-items">

          {cart.map((item) => (
            <div
              className="cart-item"
              key={item.cart_id}
            >

              {/* PRODUCT IMAGE */}

              <div className="cart-image">
                {item.image ? (
                  <img
                    src={`${IMAGE_URL}/${item.image}`}
                    alt={item.product_name}
                  />
                ) : (
                  <div className="no-cart-image">
                    No Image
                  </div>
                )}
              </div>

              {/* PRODUCT INFORMATION */}

              <div className="cart-info">

                <h2>
                  {item.product_name}
                </h2>

                {item.status && item.status !== "available" && (
                  <p><strong>This item is {item.status}. {item.status !== "reserved" && "Please remove it."}</strong></p>
                )}

                <p>
                  Size: {item.size || "N/A"}
                </p>

                <p>
                  Condition: {item.condition_status || "N/A"}
                </p>

                <p>
                  Price: NPR{" "}
                  {Number(item.price || 0).toFixed(2)}
                </p>

                {/* REMOVE */}

                <button
                  className="remove-button"
                  onClick={() => removeItem(item.cart_id)}
                >
                  Remove
                </button>

              </div>

            </div>
          ))}

        </div>

        {/* =================================================
            CART SUMMARY
        ================================================= */}

        <div className="cart-summary">

          <h2>Cart Summary</h2>

          <p>
            Total Items: {cart.length}
          </p>

          <h2>
            Total: NPR {total.toFixed(2)}
          </h2>

          {/* =================================================
              SAME CHECKOUT PAGE AS BUY NOW
          ================================================= */}

          <button
            className="checkout-button"
            onClick={handleCheckout}
          >
            Proceed to Checkout
          </button>

        </div>

      </div>
    </div>
  );
}

export default Cart;