import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";
import "./Marketplace.css";

function Marketplace() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [error, setError] = useState("");

  // =====================================================
  // GET CURRENT USER
  // =====================================================

  const getUser = () => {
    try {
      const savedUser = localStorage.getItem("user");

      if (!savedUser) {
        return null;
      }

      return JSON.parse(savedUser);
    } catch (error) {
      console.error("Unable to read logged-in user:", error);
      return null;
    }
  };

  // =====================================================
  // LOAD PRODUCTS
  // =====================================================

  useEffect(() => {
    fetch(`${API_URL}/products`, {
      credentials: "include",
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to connect to server");
        }

        return response.json();
      })
      .then((data) => {
        if (data.success) {
          setProducts(data.products || []);
        } else {
          setError("Unable to load products.");
        }

        setLoading(false);
      })
      .catch((error) => {
        console.error("Marketplace error:", error);
        setError("Unable to connect to the server.");
        setLoading(false);
      });
  }, []);

  // =====================================================
  // LOAD FAVORITES
  // =====================================================

  useEffect(() => {
    const user = getUser();

    // Favorites are only available for buyers
    if (!user || user.role !== "buyer") {
      return;
    }

    fetch(`${API_URL}/favorites`, {
      method: "GET",
      credentials: "include",
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to load favorites");
        }

        return response.json();
      })
      .then((data) => {
        if (data.success) {
          const favoriteIds = (data.favorites || []).map(
            (product) => Number(product.product_id)
          );

          setFavorites(favoriteIds);
        }
      })
      .catch((error) => {
        console.error("Favorites loading error:", error);
      });
  }, []);

  // =====================================================
  // TOGGLE FAVORITE
  // =====================================================

  const handleFavorite = async (e, productId) => {
    e.preventDefault();
    e.stopPropagation();

    const user = getUser();

    // User is not logged in
    if (!user) {
      alert("Please login to add items to your favorites.");
      navigate("/login");
      return;
    }

    // Only buyers can favorite products
    if (user.role !== "buyer") {
      alert("Only buyer accounts can add products to favorites.");
      return;
    }

    if (favoritesLoading) {
      return;
    }

    setFavoritesLoading(true);

    try {
      const response = await fetch(`${API_URL}/favorites`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          product_id: Number(productId),
        }),
      });

      const data = await response.json();

      console.log("Favorite response:", data);

      if (!response.ok || !data.success) {
        alert(data.message || "Unable to update favorites.");
        return;
      }

      // Add or remove product from local favorites
      if (data.favorited) {
        setFavorites((previousFavorites) => [
          ...previousFavorites,
          Number(productId),
        ]);
      } else {
        setFavorites((previousFavorites) =>
          previousFavorites.filter(
            (id) => id !== Number(productId)
          )
        );
      }
    } catch (error) {
      console.error("Favorite error:", error);
      alert("Unable to update favorite. Please try again.");
    } finally {
      setFavoritesLoading(false);
    }
  };

  // =====================================================
  // CHECK IF PRODUCT IS FAVORITED
  // =====================================================

  const isFavorite = (productId) => {
    return favorites.includes(Number(productId));
  };

  // =====================================================
  // CATEGORIES
  // =====================================================

  const categories = [
    "All",
    "Dresses",
    "Tops",
    "Bottoms",
    "Jackets",
    "Shoes",
    "Accessories",
    "Other",
  ];

  // =====================================================
  // FILTER + SEARCH + SORT
  // =====================================================

  const filteredProducts = useMemo(() => {
    let result = [...products];

    // SEARCH
    if (search.trim()) {
      const searchTerm = search.toLowerCase();

      result = result.filter((product) =>
        [
          product.product_name,
          product.category,
          product.size,
          product.condition_status,
          product.seller_name,
        ]
          .filter(Boolean)
          .some((value) =>
            value.toString().toLowerCase().includes(searchTerm)
          )
      );
    }

    // CATEGORY
    if (category !== "All") {
      result = result.filter(
        (product) =>
          product.category?.toLowerCase() === category.toLowerCase()
      );
    }

    // SORT
    if (sortBy === "price-low") {
      result.sort(
        (a, b) => Number(a.price) - Number(b.price)
      );
    }

    if (sortBy === "price-high") {
      result.sort(
        (a, b) => Number(b.price) - Number(a.price)
      );
    }

    if (sortBy === "name") {
      result.sort((a, b) =>
        (a.product_name || "").localeCompare(
          b.product_name || ""
        )
      );
    }

    return result;
  }, [products, search, category, sortBy]);

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="marketplace-page">
        <div className="marketplace-loading">
          <div className="loading-spinner"></div>

          <h2>Finding beautiful pieces...</h2>

          <p>
            Please wait while we load the marketplace.
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error) {
    return (
      <div className="marketplace-page">
        <div className="marketplace-error">

          <div className="error-icon">!</div>

          <h2>Something went wrong</h2>

          <p>{error}</p>

          <p className="error-help">
            Please make sure the Go backend and MySQL are running.
          </p>

          <button
            className="retry-button"
            onClick={() => window.location.reload()}
          >
            Try Again
          </button>

        </div>
      </div>
    );
  }

  // =====================================================
  // MARKETPLACE
  // =====================================================

  return (
    <div className="marketplace-page">

      {/* =========================
          MARKETPLACE HEADER
      ========================== */}

      <section className="marketplace-header">

        <div className="marketplace-heading">

          <span className="eyebrow">
            KLOSET MARKETPLACE
          </span>

          <h1>
            Find pieces you'll love.
          </h1>

          <p>
            Discover pre-loved fashion from sellers
            in the KLOSET community.
          </p>

        </div>

        {/* SEARCH */}

        <div className="marketplace-search">

          <span className="search-icon">
            ⌕
          </span>

          <input
            type="text"
            placeholder="Search clothes, shoes, accessories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {search && (
            <button
              className="clear-search"
              onClick={() => setSearch("")}
              type="button"
            >
              ×
            </button>
          )}

        </div>

      </section>


      {/* =========================
          FILTER BAR
      ========================== */}

      <section className="marketplace-toolbar">

        <div className="category-filters">

          {categories.map((item) => (
            <button
              key={item}
              type="button"
              className={`category-button ${
                category === item ? "active" : ""
              }`}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}

        </div>


        <div className="marketplace-controls">

          <span className="result-count">

            {filteredProducts.length}{" "}

            {filteredProducts.length === 1
              ? "item"
              : "items"}

          </span>


          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="sort-select"
          >
            <option value="newest">
              Sort: Newest
            </option>

            <option value="price-low">
              Price: Low to High
            </option>

            <option value="price-high">
              Price: High to Low
            </option>

            <option value="name">
              Name: A–Z
            </option>

          </select>

        </div>

      </section>


      {/* =========================
          PRODUCTS
      ========================== */}

      <section className="marketplace-products">

        {filteredProducts.length > 0 ? (

          <div className="marketplace-grid">

            {filteredProducts.map((product) => (

              <Link
                key={product.product_id}
                to={`/product/${product.product_id}`}
                className="marketplace-card"
              >

                {/* IMAGE */}

                <div className="marketplace-card-image">

                  {product.image ? (

                    <img
                      src={`${IMAGE_URL}/${product.image}`}
                      alt={product.product_name}
                    />

                  ) : (

                    <div className="no-image">
                      <span>No image</span>
                    </div>

                  )}


                  {/* FAVORITE BUTTON */}

                  <button
                    className={`favorite-button ${
                      isFavorite(product.product_id)
                        ? "favorited"
                        : ""
                    }`}
                    type="button"
                    onClick={(e) =>
                      handleFavorite(
                        e,
                        product.product_id
                      )
                    }
                    aria-label={
                      isFavorite(product.product_id)
                        ? "Remove from favorites"
                        : "Add to favorites"
                    }
                    title={
                      isFavorite(product.product_id)
                        ? "Remove from favorites"
                        : "Add to favorites"
                    }
                  >
                    {isFavorite(product.product_id)
                      ? "♥"
                      : "♡"}
                  </button>

                </div>


                {/* PRODUCT INFO */}

                <div className="marketplace-card-info">

                  <div className="product-top-row">

                    <h3>
                      {product.product_name}
                    </h3>

                    <span className="product-price">
                      NPR{" "}
                      {Number(
                        product.price
                      ).toLocaleString()}
                    </span>

                  </div>


                  <div className="product-meta">

                    {product.size && (
                      <span className="product-badge">
                        {product.size}
                      </span>
                    )}

                    {product.condition_status && (
                      <span className="product-badge">
                        {product.condition_status}
                      </span>
                    )}

                  </div>


                  <div className="seller-row">

                    <span className="seller-avatar">

                      {product.seller_name
                        ? product.seller_name
                            .charAt(0)
                            .toUpperCase()
                        : "S"}

                    </span>

                    <span>
                      {product.seller_name ||
                        "KLOSET Seller"}
                    </span>

                  </div>

                </div>

              </Link>

            ))}

          </div>

        ) : (

          <div className="empty-marketplace">

            <div className="empty-icon">
              ⌕
            </div>

            <h2>
              No pieces found
            </h2>

            <p>
              We couldn't find anything matching
              your search or filters.
            </p>

            <button
              type="button"
              className="clear-filters-button"
              onClick={() => {
                setSearch("");
                setCategory("All");
                setSortBy("newest");
              }}
            >
              Clear Filters
            </button>

          </div>

        )}

      </section>

    </div>
  );
}

export default Marketplace;