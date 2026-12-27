
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";
import "./Home.css";

function Home() {
  const navigate = useNavigate();

  const getStoredUser = () => {
    try {
      const storedUser = localStorage.getItem("user");
      return storedUser ? JSON.parse(storedUser) : null;
    } catch {
      return null;
    }
  };

  const user = getStoredUser();

  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState(new Set());

  // Hero carousel
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const categories = [
    { name: "All", icon: "✦" },
    { name: "Dresses", icon: "◌" },
    { name: "Tops", icon: "⌁" },
    { name: "Bottoms", icon: "▱" },
    { name: "Jackets", icon: "◇" },
    { name: "Shoes", icon: "⌕" },
    { name: "Accessories", icon: "✧" },
  ];

  // =========================================================
  // HERO SLIDES - REAL KLOSET PRODUCTS
  // =========================================================

  const heroSlides = useMemo(() => {
    return products
      .filter((product) => product.image)
      .slice(0, 5);
  }, [products]);

  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused) return;

    const interval = setInterval(() => {
      setActiveHeroSlide((previous) =>
        (previous + 1) % heroSlides.length
      );
    }, 7000);

    return () => clearInterval(interval);
  }, [heroSlides.length, heroPaused]);

  useEffect(() => {
    setActiveHeroSlide(0);
  }, [heroSlides.length]);

  const nextHeroSlide = () => {
    if (heroSlides.length <= 1) return;

    setActiveHeroSlide((previous) =>
      (previous + 1) % heroSlides.length
    );
  };

  const previousHeroSlide = () => {
    if (heroSlides.length <= 1) return;

    setActiveHeroSlide((previous) =>
      (previous - 1 + heroSlides.length) % heroSlides.length
    );
  };

  // =========================================================
  // LOAD PRODUCTS
  // =========================================================

  useEffect(() => {
    const loadProducts = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/products`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Unable to connect to the marketplace.");
        }

        const data = await response.json();

        if (!data.success) {
          throw new Error(data.message || "Unable to load products.");
        }

        setProducts(data.products || []);
      } catch (loadError) {
        console.error("Home products error:", loadError);
        setError(loadError.message || "Unable to load products.");
      } finally {
        setLoading(false);
      }
    };

    loadProducts();
  }, []);

  // =========================================================
  // LOAD BUYER FAVORITES
  // =========================================================

  useEffect(() => {
    if (!user || user.role !== "buyer") return;

    fetch(`${API_URL}/favorites`, {
      credentials: "include",
    })
      .then((response) => response.json())
      .then((data) => {
        if (data.success) {
          setFavorites(
            new Set(
              (data.favorites || []).map((item) =>
                Number(item.product_id)
              )
            )
          );
        }
      })
      .catch((favoriteError) => {
        console.error("Favorites loading error:", favoriteError);
      });
  }, []);

  // =========================================================
  // SELL BUTTON
  // =========================================================

  const handleSellNow = () => {
    if (!user) {
      navigate("/login");
      return;
    }

    if (user.role === "seller") {
      navigate("/seller-dashboard");
      return;
    }

    navigate("/login");
  };

  // =========================================================
  // FAVORITE
  // =========================================================

  const toggleFavorite = async (productId, event) => {
    event.preventDefault();
    event.stopPropagation();

    const currentUser = getStoredUser();

    if (!currentUser) {
      navigate("/login");
      return;
    }

    if (currentUser.role !== "buyer") return;

    const numericId = Number(productId);
    const wasFavorite = favorites.has(numericId);

    setFavorites((previous) => {
      const next = new Set(previous);

      if (wasFavorite) {
        next.delete(numericId);
      } else {
        next.add(numericId);
      }

      return next;
    });

    try {
      const response = await fetch(`${API_URL}/favorites`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          product_id: numericId,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update favorite."
        );
      }
    } catch (favoriteError) {
      console.error("Favorite error:", favoriteError);

      setFavorites((previous) => {
        const next = new Set(previous);

        if (wasFavorite) {
          next.add(numericId);
        } else {
          next.delete(numericId);
        }

        return next;
      });
    }
  };

  // =========================================================
  // FILTER PRODUCTS
  // =========================================================

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !term ||
        [
          product.product_name,
          product.category,
          product.size,
          product.condition_status,
          product.seller_name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(term)
          );

      const matchesCategory =
        category === "All" ||
        product.category?.toLowerCase() === category.toLowerCase();

      return matchesSearch && matchesCategory;
    });
  }, [products, search, category]);

  const visibleProducts = filteredProducts.slice(0, 8);

  const scrollToProducts = () => {
    document.getElementById("home-products")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const currentHeroProduct = heroSlides[activeHeroSlide];

  return (
    <main className="home-page">

      {/* HERO */}

      <section className="home-hero-section">

        <div className="home-hero-content">

          <div className="home-eyebrow-row">
            <span className="home-eyebrow">KLOSET NEPAL</span>
            <span className="home-eyebrow-line" />
            <span className="home-eyebrow-note">
              PRE-LOVED · RELOVED
            </span>
          </div>

          <h1>
            Fashion that
            <br />
            <span>finds a new home.</span>
          </h1>

          <p className="home-hero-description">
            Discover affordable pre-loved fashion from
            people in the KLOSET community — or turn the
            pieces you no longer wear into someone else's
            next favorite.
          </p>

          <div className="home-hero-actions">
            <button
              type="button"
              className="home-primary-button"
              onClick={() => navigate("/marketplace")}
            >
              Shop the marketplace
              <span>↗</span>
            </button>

            <button
              type="button"
              className="home-text-button"
              onClick={handleSellNow}
            >
              Sell your clothes
              <span>→</span>
            </button>
          </div>

          <div className="home-trust-row">
            <div>
              <strong>ONE-OF-A-KIND</strong>
              <span>Every item is unique</span>
            </div>

            <div>
              <strong>BETTER VALUE</strong>
              <span>Pre-loved, not overpriced</span>
            </div>

            <div>
              <strong>LESS WASTE</strong>
              <span>Give clothes another life</span>
            </div>
          </div>

        </div>

        {/* INTERACTIVE CLOTHING CAROUSEL */}

        <div
          className="home-hero-visual"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onFocus={() => setHeroPaused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setHeroPaused(false);
            }
          }}
        >

          {currentHeroProduct ? (
            <Link
              to={`/product/${currentHeroProduct.product_id}`}
              className="home-hero-slide"
              key={currentHeroProduct.product_id}
            >
              <img
                src={`${IMAGE_URL}/${currentHeroProduct.image}`}
                alt={currentHeroProduct.product_name || "Pre-loved fashion"}
              />

             
             <div className="home-hero-slide-overlay">
  <span>PRE-LOVED · RELOVED</span>
</div>
            </Link>
          ) : (
            <div className="home-hero-placeholder">
              <span className="home-hero-placeholder-symbol">✦</span>
              <strong>PRE-LOVED</strong>
              <span>FASHION FINDS A NEW HOME</span>
            </div>
          )}

          {heroSlides.length > 1 && (
            <>
              <button
                type="button"
                className="home-hero-arrow home-hero-prev"
                onClick={previousHeroSlide}
                aria-label="Previous clothing item"
              >
                ‹
              </button>

              <button
                type="button"
                className="home-hero-arrow home-hero-next"
                onClick={nextHeroSlide}
                aria-label="Next clothing item"
              >
                ›
              </button>

              <div className="home-hero-dots">
                {heroSlides.map((product, index) => (
                  <button
                    key={product.product_id}
                    type="button"
                    className={`home-hero-dot ${
                      activeHeroSlide === index ? "active" : ""
                    }`}
                    onClick={() => setActiveHeroSlide(index)}
                    aria-label={`Show clothing item ${index + 1}`}
                    aria-current={
                      activeHeroSlide === index ? "true" : undefined
                    }
                  />
                ))}
              </div>
            </>
          )}

          <div className="home-hero-caption">
            <span>♡</span>
            <span>GOOD CLOTHES DESERVE ANOTHER LIFE</span>
          </div>

        </div>

      </section>

      {/* SEARCH + CATEGORIES */}

      <section className="home-discovery">
        <div className="home-discovery-inner">

          <div className="home-section-intro">
            <span className="home-kicker">START EXPLORING</span>
            <h2>
              Find something
              <br />
              that feels like you.
            </h2>
          </div>

          <div className="home-search-wrap">
            <span className="home-search-icon">⌕</span>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onFocus={scrollToProducts}
              placeholder="Search dresses, tops, shoes, accessories..."
              aria-label="Search KLOSET products"
            />

            {search && (
              <button
                type="button"
                className="home-search-clear"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                ×
              </button>
            )}

            <button
              type="button"
              className="home-search-button"
              onClick={scrollToProducts}
            >
              Search
            </button>
          </div>

          <div className="home-category-chips">
            {categories.map((item) => (
              <button
                key={item.name}
                type="button"
                className={`home-category-chip ${
                  category === item.name ? "active" : ""
                }`}
                onClick={() => {
                  setCategory(item.name);
                  scrollToProducts();
                }}
              >
                <span>{item.icon}</span>
                {item.name}
              </button>
            ))}
          </div>

        </div>
      </section>

      {/* RECENT PRODUCTS */}

      <section className="home-products" id="home-products">

        <div className="home-products-heading">
          <div>
            <span className="home-kicker">
              FRESH FROM THE COMMUNITY
            </span>

            <h2>
              {category === "All" ? "Recently listed" : category}
            </h2>

            <p>
              {search
                ? `Showing pieces matching “${search}”.`
                : "Pieces worth discovering before someone else finds them."}
            </p>
          </div>

          <Link to="/marketplace" className="home-see-all">
            Browse all pieces
            <span>↗</span>
          </Link>
        </div>

        {loading && (
          <div className="home-product-state">
            <div className="home-loader" />
            <p>Finding beautiful pieces...</p>
          </div>
        )}

        {!loading && error && (
          <div className="home-product-state home-product-error">
            <div className="state-symbol">!</div>
            <h3>We couldn't load the latest pieces.</h3>
            <p>{error}</p>

            <button
              type="button"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && visibleProducts.length > 0 && (
          <div className="home-product-grid">
            {visibleProducts.map((product) => {
              const productId = Number(product.product_id);
              const isFavorite = favorites.has(productId);

              return (
                <Link
                  key={product.product_id}
                  to={`/product/${product.product_id}`}
                  className="home-product-card"
                >
                  <div className="home-product-image">
                    {product.image ? (
                      <img
                        src={`${IMAGE_URL}/${product.image}`}
                        alt={product.product_name}
                        loading="lazy"
                      />
                    ) : (
                      <div className="home-no-image">
                        <span>KLOSET</span>
                        No image available
                      </div>
                    )}

                    <span className="home-condition-badge">
                      {product.condition_status || "Pre-loved"}
                    </span>

                    <button
                      type="button"
                      className={`home-favorite-button ${
                        isFavorite ? "active" : ""
                      }`}
                      onClick={(event) =>
                        toggleFavorite(productId, event)
                      }
                      aria-label={
                        isFavorite
                          ? "Remove from favorites"
                          : "Add to favorites"
                      }
                    >
                      {isFavorite ? "♥" : "♡"}
                    </button>
                  </div>

                  <div className="home-product-info">
                    <div className="home-product-name-row">
                      <h3>{product.product_name}</h3>
                      <strong>
                        NPR {Number(product.price || 0).toLocaleString()}
                      </strong>
                    </div>

                    <div className="home-product-meta">
                      {product.category && (
                        <span>{product.category}</span>
                      )}

                      {product.size && (
                        <span>Size {product.size}</span>
                      )}
                    </div>

                    <div className="home-seller-row">
                      <span className="home-seller-avatar">
                        {(product.seller_name || "S")
                          .charAt(0)
                          .toUpperCase()}
                      </span>

                      <span>
                        @{product.seller_name || "KLOSET Seller"}
                      </span>

                      <span className="home-card-arrow">↗</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {!loading && !error && visibleProducts.length === 0 && (
          <div className="home-product-state">
            <div className="state-symbol">⌕</div>
            <h3>No pieces found.</h3>
            <p>
              Try another search or choose a different category.
            </p>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategory("All");
              }}
            >
              Clear filters
            </button>
          </div>
        )}

      </section>

      {/* SELLER CTA */}

      <section className="home-sell-section">
        <div className="home-sell-content">
          <span className="home-kicker">
            YOUR CLOSET HAS VALUE
          </span>

          <h2>
            Don't let good clothes
            <br />
            sit unworn.
          </h2>

          <p>
            List pieces you no longer reach for,
            connect with interested buyers, and
            give your clothes a second life.
          </p>

          <button
            type="button"
            className="home-light-button"
            onClick={handleSellNow}
          >
            Start selling
            <span>→</span>
          </button>
        </div>

        <div className="home-sell-note" aria-hidden="true">
          <span>WEAR</span>
          <strong>MORE.</strong>
          <span>WASTE</span>
          <strong>LESS.</strong>
        </div>
      </section>

      {/* KLOSET PLUS */}

      <section className="home-plus-section">
        <div className="home-plus-mark">+</div>

        <div className="home-plus-content">
          <span className="home-kicker">FOR ACTIVE SELLERS</span>

          <h2>More listings. More visibility.</h2>

          <p>
            KLOSET Plus gives sellers more room to
            list, priority placement, and extra
            support as their closet grows.
          </p>
        </div>

        <Link to="/closet-plus" className="home-dark-button">
          Explore KLOSET Plus
          <span>↗</span>
        </Link>
      </section>

      {/* FOOTER NOTE */}

      <section className="home-bottom-note">
        <span>KLOSET</span>

        <p>
          Pre-loved fashion, passed on with purpose.
        </p>

        <Link to="/marketplace">
          Explore the marketplace →
        </Link>
      </section>

    </main>
  );
}

export default Home;
