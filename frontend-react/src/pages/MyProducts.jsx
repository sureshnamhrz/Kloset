import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";

import "./MyProducts.css";

function MyProducts() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const sellerId = user?.user_id;

  // =====================================================
  // LOAD PRODUCTS
  // =====================================================

  const loadProducts = async () => {
    if (!sellerId || user?.role !== "seller") {
      setError("Only sellers can access this page.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/my-products`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Server error");
      }

      const data = await response.json();

      console.log("My Products:", data);

      if (data.success) {
        setProducts(Array.isArray(data.products) ? data.products : []);
        setError("");
      } else {
        setError(data.message || "Unable to load products.");
      }
    } catch (error) {
      console.error("MY PRODUCTS ERROR:", error);

      setError(error.message || "Unable to load products.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  // =====================================================
  // BOOST PRODUCT
  // =====================================================

  const boostProduct = async (productId) => {
    const confirmBoost = window.confirm(
      "Boost this product for 7 days? 🚀"
    );

    if (!confirmBoost) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/products/boost`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          product_id: productId,
        }),
      });

      const data = await response.json();

      console.log("Boost response:", data);

      if (data.success) {
        alert("Product boosted successfully! 🚀");
        loadProducts();
      } else {
        alert(data.message || "Unable to boost product.");
      }
    } catch (error) {
      console.error("Boost error:", error);

      alert("Unable to connect to the server.");
    }
  };

  // =====================================================
  // DELETE PRODUCT
  // =====================================================

  const deleteProduct = async (productId) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this product?"
    );

    if (!confirmDelete) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/products/delete?id=${productId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const text = await response.text();

      console.log("Delete response:", text);

      let parsed;

      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }

      if (parsed && !parsed.success) {
        alert(parsed.message || "Unable to delete product.");
        return;
      }

      alert("Product deleted successfully.");

      loadProducts();
    } catch (error) {
      console.error("Delete error:", error);

      alert("Unable to delete product.");
    }
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="my-products-page">
        <div className="my-products-loading">
          <h2>Loading your products...</h2>
        </div>
      </div>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error) {
    return (
      <div className="my-products-page">
        <div className="my-products-error">
          <h1>My Products</h1>

          <p>{error}</p>

          <button
            onClick={() => navigate("/seller-dashboard")}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="my-products-page">

      {/* =========================
          HEADER
      ========================= */}

      <div className="my-products-header">
        <div>
          <span className="my-products-eyebrow">
            SELLER SPACE
          </span>

          <h1>My Products</h1>

          <p>Manage your KLOSET listings</p>
        </div>

        <button
          className="add-product-button"
          onClick={() => navigate("/add-product")}
        >
          + Add Product
        </button>
      </div>

      {/* =========================
          EMPTY
      ========================= */}

      {products.length === 0 ? (
        <div className="empty-products">
          <div className="empty-products-icon">
            👗
          </div>

          <h2>
            You haven't listed any products yet.
          </h2>

          <p>
            Start selling by adding your first pre-loved item.
          </p>

          <button
            onClick={() => navigate("/add-product")}
          >
            Add Your First Product →
          </button>
        </div>
      ) : (
        <div className="seller-product-grid">

          {products.map((product) => {
            const isBoosted =
              Number(product.is_boosted) === 1;

            return (
              <article
                className="seller-product-card"
                key={product.product_id}
              >

                {/* =========================
                    IMAGE
                ========================= */}

                <div className="seller-product-image">

                  {product.image ? (
                    <img
                      src={`${IMAGE_URL}/${product.image}`}
                      alt={product.product_name}
                    />
                  ) : (
                    <div className="no-product-image">
                      <span>📷</span>
                      <p>No Image</p>
                    </div>
                  )}

                  {isBoosted && (
                    <span className="boosted-badge">
                      🚀 BOOSTED
                    </span>
                  )}

                </div>

                {/* =========================
                    INFORMATION
                ========================= */}

                <div className="seller-product-info">

                  <div className="seller-product-main">

                    <h2 className="seller-product-name">
                      {product.product_name}
                    </h2>

                    <p className="seller-product-price">
                      NPR{" "}
                      {Number(product.price || 0).toLocaleString(
                        "en-NP",
                        {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }
                      )}
                    </p>

                    {product.description && (
                      <p className="seller-product-description">
                        {product.description}
                      </p>
                    )}

                  </div>

                  {/* =========================
                      DETAILS
                  ========================= */}

                  <div className="seller-product-details">

                    <div className="product-detail-item">
                      <span>Category</span>
                      <strong>{product.category || "—"}</strong>
                    </div>

                    <div className="product-detail-item">
                      <span>Size</span>
                      <strong>{product.size || "—"}</strong>
                    </div>

                    <div className="product-detail-item">
                      <span>Condition</span>
                      <strong>
                        {product.condition_status || "—"}
                      </strong>
                    </div>

                    <div className="product-detail-item">
                      <span>Status</span>
                      <strong className="product-status">
                        {product.status || "available"}
                      </strong>
                    </div>

                  </div>

                  {/* =========================
                      BOOST INFO
                  ========================= */}

                  {isBoosted && product.boost_end && (
                    <p className="boost-info">
                      🚀 Boosted until: {product.boost_end}
                    </p>
                  )}

                  {/* =========================
                      BUTTONS
                  ========================= */}

                  <div className="seller-product-actions">

                    {!isBoosted && product.status === "available" && (
                      <button
                        className="boost-button"
                        onClick={() =>
                          boostProduct(product.product_id)
                        }
                      >
                        🚀 Boost Product
                      </button>
                    )}

                    {product.status === "available" && (
                      <>
                    <button
                      className="edit-button"
                      onClick={() =>
                        navigate(
                          `/edit-product/${product.product_id}`
                        )
                      }
                    >
                      ✏️ Edit
                    </button>

                    <button
                      className="delete-button"
                      onClick={() =>
                        deleteProduct(product.product_id)
                      }
                    >
                      🗑️ Delete
                    </button>
                      </>
                    )}

                  </div>

                </div>

              </article>
            );
          })}

        </div>
      )}
    </div>
  );
}

export default MyProducts;