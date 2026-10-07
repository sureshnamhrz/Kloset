import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import "./MyOrders.css";
import { API_URL, IMAGE_URL } from "../services/config";

function MyOrders() {
  const navigate = useNavigate();

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || user.role !== "buyer") {
      setError("Only buyers can view their orders.");
      setLoading(false);
      return;
    }

    fetch(`${API_URL}/orders`, { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        if (data.success) {
          setOrders(data.orders || []);
        } else if (data.login_required) {
          navigate("/login");
          return;
        } else {
          setError(data.message || "Unable to load orders.");
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Unable to connect to the server.");
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="checkout-page">
        <h2>Loading your orders...</h2>
      </div>
    );
  }

  if (error) {
    return (
      <div className="checkout-page">
        <h1>My Orders</h1>
        <p>{error}</p>
        <button onClick={() => navigate("/marketplace")} className="checkout-button">
          Go to Marketplace
        </button>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <h1>My Orders 🧾</h1>

      {orders.length === 0 ? (
        <div className="empty-checkout">
          <h2>You haven't placed any orders yet.</h2>
          <button
            onClick={() => navigate("/marketplace")}
            className="back-marketplace-button"
          >
            Browse Marketplace
          </button>
        </div>
      ) : (
        <div className="orders-list">
          {orders.map((order) => (
            <div className="order-card" key={order.order_id}>
              <div className="order-header">
                <div>
                  <h2>Order #{order.order_id}</h2>
                  <p>{order.created_at}</p>
                </div>

                <div className="order-total">
                  <strong>NPR {Number(order.total_amount).toFixed(2)}</strong>
                  <span>
                    {order.status} · {order.payment_status}
                  </span>
                </div>
              </div>

              <div className="order-items">
                {order.items.map((item) => (
                  <div className="order-item" key={item.order_item_id}>
                    <div className="order-item-image">
                      {item.image ? (
                        <img
                          src={`${IMAGE_URL}/${item.image}`}
                          alt={item.product_name}
                        />
                      ) : (
                        <span>No Image</span>
                      )}
                    </div>

                    <div className="order-item-info">
                      <h3>{item.product_name}</h3>
                      <p>Size: {item.size}</p>
                      <p>NPR {Number(item.price).toFixed(2)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyOrders;