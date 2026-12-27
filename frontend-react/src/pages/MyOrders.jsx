import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./MyOrders.css";
import { IMAGE_URL } from "../services/config";
import { api, day, getUser, label, money } from "../services/api";

function ReviewForm({ itemId, onDone, onError }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api("/reviews", { order_item_id: Number(itemId), rating: Number(rating), comment });
      onDone();
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <form className="k-row" onSubmit={submit}>
      <select className="k-input" style={{ width: 110 }} value={rating} onChange={(e) => setRating(e.target.value)} aria-label="Rating">
        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
      </select>
      <input className="k-input" style={{ width: 240 }} maxLength="500" placeholder="How was the item?" value={comment} onChange={(e) => setComment(e.target.value)} />
      <button className="k-btn ghost">Review seller</button>
    </form>
  );
}

function MyOrders() {
  const navigate = useNavigate();
  const isBuyer = getUser()?.role === "buyer";
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(isBuyer);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!isBuyer) return;
    api("/orders")
      .then((data) => setOrders(data.orders || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [isBuyer]);

  useEffect(load, [load]);

  const act = async (orderId, action) => {
    if (action === "cancel" && !window.confirm(`Cancel order #${orderId}?`)) return;
    try {
      await api("/orders/action", { order_id: Number(orderId), action });
      setError("");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!isBuyer) return <div className="k-page">Only buyers can view orders.</div>;
  if (loading) return <div className="k-page">Loading your orders...</div>;

  return (
    <div className="k-page">
      <h1>My Orders 🧾</h1>
      {error && <p role="alert">{error}</p>}

      {orders.length === 0 && (
        <>
          <p className="k-muted">You haven't placed any orders yet.</p>
          <button className="k-btn" onClick={() => navigate("/marketplace")}>Browse Marketplace</button>
        </>
      )}

      {orders.map((order) => {
        const nothingSent = order.items.every((i) => i.fulfil_status === "pending");
        const canCancel = nothingSent && (order.status === "pending" || order.status === "pending_payment");
        return (
          <div className="k-card" key={order.order_id}>
            <div className="k-row between">
              <div>
                <strong>Order #{order.order_id}</strong>
                <div className="k-muted">{day(order.created_at)} · {order.payment_method === "cod" ? "Cash on delivery" : "eSewa"} ({label(order.payment_status)})</div>
              </div>
              <div className="k-row">
                <strong>{money(order.total_amount)}</strong>
                <span className="k-badge">{label(order.status)}</span>
              </div>
            </div>

            {order.items.map((item) => (
              <div key={item.order_item_id} style={{ marginTop: 14 }}>
                <div className="k-row">
                  <img className="k-thumb" src={`${IMAGE_URL}/${item.image}`} alt="" />
                  <div>
                    <strong>{item.product_name}</strong>
                    <div className="k-muted">Size {item.size} · {money(item.price)} · {item.fulfil_status === "pending" ? "not sent yet" : item.fulfil_status}</div>
                  </div>
                </div>
                {item.fulfil_status === "delivered" && !item.reviewed && (
                  <div style={{ marginTop: 8 }}>
                    <ReviewForm itemId={item.order_item_id} onDone={load} onError={setError} />
                  </div>
                )}
              </div>
            ))}

            <div className="k-row" style={{ marginTop: 14 }}>
              {order.status === "pending_payment" && (
                <button className="k-btn" onClick={() => navigate(`/payment/esewa?order_id=${order.order_id}`)}>Pay with eSewa</button>
              )}
              {order.items.some((i) => i.fulfil_status === "shipped") && (
                <button className="k-btn" onClick={() => act(order.order_id, "received")}>I received it</button>
              )}
              {canCancel && <button className="k-btn ghost" onClick={() => act(order.order_id, "cancel")}>Cancel order</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default MyOrders;
