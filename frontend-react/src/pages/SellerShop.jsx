import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { IMAGE_URL } from "../services/config";
import { api, day, money } from "../services/api";

function SellerShop() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/shop?id=${id}`).then(setData).catch((err) => setError(err.message));
  }, [id]);

  if (!data) return <div className="k-page">{error || "Loading shop..."}</div>;

  const { seller, products, reviews } = data;
  const average = reviews.reduce((sum, r) => sum + Number(r.rating), 0) / (reviews.length || 1);

  return (
    <div className="k-page">
      <h1>{seller.name}</h1>
      <p className="k-muted">
        {seller.location && `${seller.location} · `}
        {reviews.length ? `★ ${average.toFixed(1)} (${reviews.length})` : "No reviews yet"} · Joined {day(seller.created_at)}
      </p>
      {seller.bio && <p style={{ marginTop: 10 }}>{seller.bio}</p>}

      <h2>For sale ({products.length})</h2>
      <div className="k-grid">
        {products.map((p) => (
          <Link key={p.product_id} to={`/product/${p.product_id}`}>
            <img src={`${IMAGE_URL}/${p.image}`} alt={p.product_name} />
            <strong>{p.product_name}</strong>
            <div className="k-muted">{money(p.price)} · {p.size}</div>
          </Link>
        ))}
      </div>

      <h2>Reviews</h2>
      {reviews.map((r, i) => (
        <div className="k-card" key={i}>
          <strong>{"★".repeat(Number(r.rating))}{"☆".repeat(5 - Number(r.rating))}</strong>
          <p>{r.comment}</p>
          <p className="k-muted">{r.buyer_name} · {day(r.created_at)}</p>
        </div>
      ))}
    </div>
  );
}

export default SellerShop;
