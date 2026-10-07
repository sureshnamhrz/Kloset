import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";

function Favorites() {
  const navigate = useNavigate();

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadFavorites = () => {
    fetch(`${API_URL}/favorites`, { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        if (data.success) {
          setFavorites(data.favorites || []);
        } else if (data.login_required) {
          navigate("/login");
          return;
        } else {
          setError(data.message || "Unable to load favorites.");
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Unable to connect to the server.");
        setLoading(false);
      });
  };

  useEffect(() => {
    if (!user || user.role !== "buyer") {
      setError("Only buyers can use favorites.");
      setLoading(false);
      return;
    }

    loadFavorites();
  }, []);

  const removeFavorite = (productId) => {
    fetch(`${API_URL}/favorites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ product_id: productId }),
    })
      .then((response) => response.json())
      .then((data) => {
        if (data.success) {
          loadFavorites();
        } else {
          alert(data.message || "Unable to update favorites.");
        }
      })
      .catch(() => {
        alert("Unable to connect to the server.");
      });
  };

  if (loading) {
    return (
      <div className="checkout-page">
        <h2>Loading favorites...</h2>
      </div>
    );
  }

  if (error) {
    return (
      <div className="checkout-page">
        <h1>My Likes ♥</h1>
        <p>{error}</p>
        <button onClick={() => navigate("/login")} className="checkout-button">
          Login
        </button>
      </div>
    );
  }

  return (
    <div className="marketplace">
      <section className="hero">
        <h1>My Likes ♥</h1>
        <p>Your favorite pre-loved fashion finds.</p>
      </section>

      <section className="products-section">
        {favorites.length === 0 ? (
          <p className="no-products">
            No favorites yet. Tap the ♡ on any product to save it.
          </p>
        ) : (
          <div className="product-grid">
            {favorites.map((product) => (
              <div
                className="product-card"
                key={product.product_id}
                onClick={() => navigate(`/product/${product.product_id}`)}
              >
                <div className="product-image">
                  {product.image ? (
                    <img
                      src={`${IMAGE_URL}/${product.image}`}
                      alt={product.product_name}
                    />
                  ) : (
                    <span>No Image</span>
                  )}

                  <button
                    className="favorite-button favorite-remove-button"
                    aria-label="Remove from favorites"
                    onClick={(event) => {
                      event.stopPropagation();
                      removeFavorite(product.product_id);
                    }}
                  >
                    ♥
                  </button>
                </div>

                <div className="product-info">
                  <h3>{product.product_name}</h3>
                  <p className="price">NPR {product.price}</p>
                  <p>Size: {product.size}</p>
                  <p>Condition: {product.condition_status}</p>
                  <p>Seller: {product.seller_name}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Favorites;