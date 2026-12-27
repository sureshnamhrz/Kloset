import { useCallback, useEffect, useState } from "react";
import { IMAGE_URL } from "../services/config";
import { api, day, label, money } from "../services/api";

function SellerOrders() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api("/seller/orders").then(setData).catch((err) => setError(err.message));
  }, []);

  useEffect(load, [load]);

  const update = async (id, status) => {
    try {
      await api("/seller/orders/update", { order_item_id: Number(id), status });
      setError("");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!data) return <div className="k-page">{error || "Loading your sales..."}</div>;

  const { stats, sales } = data;

  return (
    <div className="k-page">
      <h1>My Sales</h1>
      <p className="k-muted">Pack and send new orders, then mark them here so the buyer can follow along.</p>

      <div className="k-stats">
        <div className="k-stat"><strong>{Number(stats.to_ship)}</strong><span>To ship</span></div>
        <div className="k-stat"><strong>{Number(stats.active_listings)}</strong><span>Active listings</span></div>
        <div className="k-stat"><strong>{money(stats.earnings)}</strong><span>Paid sales</span></div>
        <div className="k-stat">
          <strong>{Number(stats.review_count) ? `★ ${Number(stats.rating).toFixed(1)}` : "—"}</strong>
          <span>{Number(stats.review_count)} reviews</span>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      {sales.length === 0 && <p className="k-muted">No sales yet.</p>}

      {sales.map((sale) => {
        const closed = ["cancelled", "refund_needed", "pending_payment"].includes(sale.status);
        return (
          <div className="k-card" key={sale.order_item_id}>
            <div className="k-row between">
              <div className="k-row">
                <img className="k-thumb" src={`${IMAGE_URL}/${sale.image}`} alt="" />
                <div>
                  <strong>{sale.product_name}</strong>
                  <div className="k-muted">Order #{sale.order_id} · {day(sale.created_at)} · Size {sale.size}</div>
                  <div>{money(sale.price)} · {sale.payment_method} ({label(sale.payment_status)})</div>
                </div>
              </div>
              <div className="k-row">
                <span className="k-badge">
                  {closed ? label(sale.status) : sale.fulfil_status === "pending" ? "to ship" : sale.fulfil_status}
                </span>
                {!closed && sale.fulfil_status === "pending" && (
                  <button className="k-btn" onClick={() => update(sale.order_item_id, "shipped")}>Mark shipped</button>
                )}
                {!closed && sale.fulfil_status === "shipped" && (
                  <button className="k-btn" onClick={() => update(sale.order_item_id, "delivered")}>Mark delivered</button>
                )}
              </div>
            </div>
            {!closed && (
              <p className="k-muted" style={{ marginTop: 10 }}>
                Deliver to <strong>{sale.buyer_name}</strong>, {sale.phone}, {sale.delivery_address}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default SellerOrders;
