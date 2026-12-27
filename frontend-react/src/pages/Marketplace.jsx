import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_URL, IMAGE_URL } from "../services/config";
import "./Marketplace.css";

function Marketplace() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [error, setError] = useState("");

  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/products`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load products");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        if (data.success) setProducts(data.products || []);
        else setError(data.message || "Unable to load products.");
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setError("Unable to connect to the server.");
          setLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const user = getUser();
    if (!user || user.role !== "buyer") return;
    fetch(`${API_URL}/favorites`, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setFavorites((data.favorites || []).map((p) => Number(p.product_id)));
        }
      })
      .catch(console.error);
  }, []);

  const handleFavorite = async (event, productId) => {
    event.preventDefault();
    event.stopPropagation();
    const user = getUser();
    if (!user) {
      alert("Please login to add favorites.");
      navigate("/login");
      return;
    }
    if (user.role !== "buyer") {
      alert("Only buyers can add favorites.");
      return;
    }
    if (favoritesLoading) return;
    setFavoritesLoading(true);
    try {
      const response = await fetch(`${API_URL}/favorites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ product_id: Number(productId) }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        alert(data.message || "Unable to update favorites.");
        return;
      }
      setFavorites((previous) =>
        data.favorited
          ? [...new Set([...previous, Number(productId)])]
          : previous.filter((id) => id !== Number(productId))
      );
    } catch {
      alert("Unable to update favorite.");
    } finally {
      setFavoritesLoading(false);
    }
  };

  const isFavorite = (id) => favorites.includes(Number(id));

  const categories = [
    "All", "Girls", "Women", "Boys", "Men", "Unisex",
    "Kurtis", "Pajamas", "Wedding", "Casual", "Formal",
  ];

  const filteredProducts = useMemo(() => {
    let result = [...products];

    if (activeCategory !== "All") {
      const selected = activeCategory.toLowerCase();
      const genderOptions = ["girls", "women", "boys", "men", "unisex"];
      if (genderOptions.includes(selected)) {
        result = result.filter((p) =>
          String(p.gender || "").toLowerCase() === selected ||
          (selected === "girls" && String(p.gender || "").toLowerCase() === "girl") ||
          (selected === "boys" && String(p.gender || "").toLowerCase() === "boy")
        );
      } else {
        result = result.filter((p) => {
          const searchable = [
            p.category, p.product_name, p.description, p.style, p.occasion,
            p.product_type, p.tags,
          ].filter(Boolean).join(" ").toLowerCase();
          return searchable.includes(selected);
        });
      }
    }

    if (search.trim()) {
      const term = search.trim().toLowerCase();
      result = result.filter((p) =>
        [
          p.product_name, p.category, p.size, p.condition_status,
          p.seller_name, p.brand, p.location, p.gender, p.color,
          p.description, p.style, p.occasion,
        ].filter(Boolean).some((value) => String(value).toLowerCase().includes(term))
      );
    }

    if (sortBy === "price-low") result.sort((a, b) => Number(a.price) - Number(b.price));
    if (sortBy === "price-high") result.sort((a, b) => Number(b.price) - Number(a.price));
    if (sortBy === "name") {
      result.sort((a, b) => (a.product_name || "").localeCompare(b.product_name || ""));
    }
    if (sortBy === "newest") {
      result.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    }
    return result;
  }, [products, activeCategory, search, sortBy]);

  if (loading) {
    return (
      <div className="marketplace-page marketplace-state">
        <div className="loading-spinner" />
        <h2>Finding beautiful pieces...</h2>
        <p>Please wait while we load the marketplace.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="marketplace-page marketplace-state">
        <h2>Something went wrong</h2>
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>Try Again</button>
      </div>
    );
  }

  return (
    <div className="marketplace-page">
      <nav className="k-fashion-nav" aria-label="Shop by category">
        <div className="k-fashion-links">
          {categories.map((item) => (
            <button
              type="button"
              key={item}
              className={activeCategory === item ? "active" : ""}
              onClick={() => setActiveCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="k-nav-search">
          <span aria-hidden="true">⌕</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search pieces..."
            aria-label="Search marketplace"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">×</button>
          )}
        </label>
      </nav>

      <section className="k-market-intro">
        <div>
          <span className="k-market-eyebrow">PRE-LOVED FASHION · NEPAL</span>
          <h1>Find your next favourite.</h1>
          <p>Discover unique pieces. Give fashion another life.</p>
        </div>
        <div className="k-intro-mark" aria-hidden="true">K.</div>
      </section>

      <main className="k-market-main">
        <div className="k-product-toolbar">
          <div>
            <span className="k-result-count">{filteredProducts.length} pieces</span>
            {activeCategory !== "All" && <span className="k-active-category"> / {activeCategory}</span>}
          </div>
          <select
            className="k-sort-select"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            aria-label="Sort products"
          >
            <option value="newest">Newest first</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
            <option value="name">Name: A–Z</option>
          </select>
        </div>

        {filteredProducts.length ? (
          <div className="marketplace-grid">
            {filteredProducts.map((product) => (
              <Link
                key={product.product_id}
                to={`/product/${product.product_id}`}
                className="marketplace-card"
              >
                <div className="marketplace-card-image">
                  {product.image ? (
                    <img src={`${IMAGE_URL}/${product.image}`} alt={product.product_name} loading="lazy" />
                  ) : (
                    <div className="no-image">KLOSET</div>
                  )}
                  <button
                    className={`favorite-button ${isFavorite(product.product_id) ? "favorited" : ""}`}
                    onClick={(event) => handleFavorite(event, product.product_id)}
                    type="button"
                    aria-label={isFavorite(product.product_id) ? "Remove from favorites" : "Add to favorites"}
                  >
                    {isFavorite(product.product_id) ? "♥" : "♡"}
                  </button>
                  {product.condition_status && (
                    <span className="image-condition">{product.condition_status}</span>
                  )}
                </div>
                <div className="marketplace-card-info">
                  <div className="product-top-row">
                    <h3>{product.product_name}</h3>
                    <span className="product-price">NPR {Number(product.price || 0).toLocaleString()}</span>
                  </div>
                  <div className="product-meta">
                    {product.size && <span className="product-badge">{product.size}</span>}
                    {product.category && <span className="product-badge">{product.category}</span>}
                  </div>
                  <div className="seller-row">
                    <span className="seller-avatar">{(product.seller_name || "S").charAt(0).toUpperCase()}</span>
                    <span>{product.seller_name || "KLOSET Seller"}</span>
                    {product.location && <span className="seller-location">{product.location}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="empty-marketplace">
            <div className="empty-icon">⌕</div>
            <h2>No pieces found</h2>
            <p>Try another category or search term.</p>
            <button className="clear-filters-button" onClick={() => { setActiveCategory("All"); setSearch(""); }}>
              Show all pieces
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default Marketplace;
