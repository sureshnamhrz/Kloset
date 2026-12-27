
import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { api } from "../services/api";
import { API_URL, IMAGE_URL } from "../services/config";
import "./ProductDetails.css";

function ProductDetails() {
  const navigate = useNavigate();

  const getStoredUser = () => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  };
  const user = getStoredUser();

  const { id } = useParams();

  const [product, setProduct] = useState(null);
  const [images, setImages] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);

  const [similarProducts, setSimilarProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartMessage, setCartMessage] = useState("");

  // =====================================================
  // GET PRODUCT DETAILS
  // =====================================================

  useEffect(() => {
    setLoading(true);
    setError("");
    setCartMessage("");
    setProduct(null);
    setImages([]);
    setSelectedImage(null);

    fetch(`${API_URL}/product-details?id=${id}`, {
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
          setProduct(data.product);
          setImages(data.images || []);

          if (data.images && data.images.length > 0) {
            setSelectedImage(data.images[0].image);
          } else if (data.product.image) {
            setSelectedImage(data.product.image);
          }
        } else {
          setError(data.message || "Product not found.");
        }

        setLoading(false);
      })
      .catch((error) => {
        console.error("Product details error:", error);
        setError("Unable to connect to the server.");
        setLoading(false);
      });
  }, [id]);

  // =====================================================
  // GET SIMILAR PRODUCTS
  // =====================================================

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/products`, { credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error("Failed to load products");
        return response.json();
      })
      .then((data) => {
        const allProducts = Array.isArray(data)
          ? data
          : data.products || data.rows || [];
        const available = allProducts.filter((item) =>
          Number(item.product_id) !== Number(id) &&
          String(item.status || "available").toLowerCase() === "available"
        );
        const category = String(product?.category || "").trim().toLowerCase();
        const gender = String(product?.gender || "").trim().toLowerCase();
        let related = category
          ? available.filter((item) =>
              String(item.category || "").trim().toLowerCase() === category
            )
          : [];
        if (related.length < 4 && gender) {
          const sameGender = available.filter((item) =>
            String(item.gender || "").trim().toLowerCase() === gender &&
            !related.some((existing) => Number(existing.product_id) === Number(item.product_id))
          );
          related = [...related, ...sameGender];
        }
        if (related.length < 4) {
          related = [
            ...related,
            ...available.filter((item) =>
              !related.some((existing) => Number(existing.product_id) === Number(item.product_id))
            ),
          ];
        }
        if (!cancelled) setSimilarProducts(related.slice(0, 8));
      })
      .catch((error) => {
        console.error("Similar products error:", error);
        if (!cancelled) setSimilarProducts([]);
      });
    return () => { cancelled = true; };
  }, [id, product?.category, product?.gender]);

  // =====================================================
  // ADD TO CART
  // =====================================================

  const report = async () => {
    const reason = window.prompt("What is wrong with this listing?");
    if (!reason) return;

    try {
      const result = await api("/reports", {
        product_id: product.product_id,
        reason,
      });

      setCartMessage(result.message);
    } catch (err) {
      setCartMessage(err.message);
    }
  };

  const addToCart = () => {
    if (!user) {
      navigate("/login");
      return;
    }

    if (
      user.role === "seller" &&
      Number(user.user_id) === Number(product.seller_id)
    ) {
      setCartMessage("You cannot buy your own product.");
      return;
    }

    if (user.role !== "buyer") {
      setCartMessage(
        "Please login as a buyer to purchase this item."
      );
      return;
    }

    fetch(`${API_URL}/cart/add`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        product_id: product.product_id,
      }),
    })
      .then((response) => response.json())
      .then((data) => {
        if (data.login_required) {
          navigate("/login");
          return;
        }

        if (data.success) {
          setCartMessage("Product added to cart! 🛒");
        } else {
          setCartMessage(data.message);
        }
      })
      .catch((error) => {
        console.error("Add to cart error:", error);
        setCartMessage("Unable to connect to the server.");
      });
  };

  // =====================================================
  // CHAT WITH SELLER
  // =====================================================

  const chatWithSeller = async () => {
    if (!user) {
      navigate("/login");
      return;
    }

    if (Number(user.user_id) === Number(product.seller_id)) {
      setCartMessage("You cannot chat with yourself.");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/conversations/create`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            product_id: product.product_id,
          }),
        }
      );

      const data = await response.json();

      if (data.login_required) {
        navigate("/login");
        return;
      }

      if (!response.ok || !data.success) {
        setCartMessage(
          data.message || "Unable to start conversation."
        );
        return;
      }

      navigate(
        `/chat?conversation_id=${data.conversation_id}`
      );
    } catch (error) {
      console.error("Chat error:", error);
      setCartMessage("Unable to connect to the server.");
    }
  };

  // =====================================================
  // BUY NOW
  // =====================================================

  const buyNow = () => {
    if (!user) {
      navigate("/login");
      return;
    }

    if (
      user.role === "seller" &&
      Number(user.user_id) === Number(product.seller_id)
    ) {
      setCartMessage("You cannot buy your own product.");
      return;
    }

    if (user.role !== "buyer") {
      setCartMessage(
        "Please login as a buyer to purchase this item."
      );
      return;
    }

    navigate(`/checkout/${product.product_id}`);
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="product-details-page product-details-state">
        <h2>Loading product...</h2>
      </div>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error || !product) {
    return (
      <div className="product-details-page product-details-state">
        <h2>{error || "Product not found."}</h2>
      </div>
    );
  }

  // =====================================================
  // PRODUCT DETAILS + SIMILAR PRODUCTS
  // =====================================================

  return (
    <div className="product-details-page">

      {/* ===============================================
          MAIN PRODUCT
      =============================================== */}

      <div className="product-details">

        {/* PRODUCT IMAGES */}

        <div className="details-gallery">

          <div className="details-main-image">
            {selectedImage ? (
              <img
                src={`${IMAGE_URL}/${selectedImage}`}
                alt={product.product_name}
              />
            ) : (
              <span>No Image</span>
            )}
          </div>

          {images.length > 1 && (
            <div className="details-thumbnails">
              {images.map((image, index) => (
                <button
                  type="button"
                  key={image.image_id || index}
                  className={`details-thumbnail ${
                    selectedImage === image.image ? "active" : ""
                  }`}
                  onClick={() => setSelectedImage(image.image)}
                >
                  <img
                    src={`${IMAGE_URL}/${image.image}`}
                    alt={`${product.product_name} ${index + 1}`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* PRODUCT INFORMATION */}

        <div className="details-info">

          <p className="details-category">
            {product.category}
          </p>

          <h1>{product.product_name}</h1>

          <h2 className="details-price">
            NPR {product.price}
          </h2>

          <div className="details-divider"></div>

          <div className="details-meta">

            <p>
              <strong>Size</strong>
              <span>{product.size}</span>
            </p>

            <p>
              <strong>Condition</strong>
              <span>{product.condition_status}</span>
            </p>

            <p>
              <strong>Seller</strong>
              <span>
                <Link to={`/seller/${product.seller_id}`}>
                  @{product.seller_name}
                </Link>
              </span>
            </p>

          </div>

          {(product.brand || product.location) && (
            <p className="k-muted">
              {[
                product.brand,
                product.location && `📍 ${product.location}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}

          <div className="details-description">
            <h3>About this item</h3>
            <p>{product.description}</p>
          </div>

          {/* PRODUCT ACTIONS */}

          {user &&
          user.role === "seller" &&
          Number(user.user_id) === Number(product.seller_id) ? (

            <button
              className="edit-product-button"
              onClick={() =>
                navigate(`/edit-product/${product.product_id}`)
              }
            >
              Edit Product
            </button>

          ) : product.status !== "available" ? (

            <p className="k-badge">
              This item is{" "}
              {product.status === "reserved"
                ? "reserved"
                : "no longer available"}
            </p>

          ) : user && user.role !== "buyer" ? (

            <p className="k-muted">
              Sign in with a buyer account to buy this item.
            </p>

          ) : (

            <div className="product-action-buttons">

              <button
                className="chat-seller-button"
                onClick={chatWithSeller}
              >
                💬 Chat with Seller
              </button>

              <button
                className="add-cart-button"
                onClick={addToCart}
              >
                Add to Cart
              </button>

              <button
                className="buy-now-button"
                onClick={buyNow}
              >
                Buy Now
              </button>

            </div>
          )}

          {user &&
            user.role !== "admin" &&
            Number(user.user_id) !== Number(product.seller_id) && (
              <button
                type="button"
                className="k-btn ghost"
                style={{ marginTop: 14 }}
                onClick={report}
              >
                Report listing
              </button>
            )}

          {cartMessage && (
            <p className="cart-message">
              {cartMessage}
            </p>
          )}

        </div>
      </div>

      {/* ===============================================
          YOU MAY ALSO LIKE
      =============================================== */}

      {similarProducts.length > 0 && (
        <section className="similar-products-section">

          <div className="similar-products-heading">
            <div>
              <p className="similar-products-subtitle">
                FIND YOUR NEXT FAVORITE
              </p>

              <h2>You May Also Like</h2>
            </div>

            <Link to="/marketplace">
              Explore Marketplace →
            </Link>
          </div>

          <div className="similar-products-grid">

            {similarProducts.slice(0, 8).map((item) => (
              <Link
                to={`/product/${item.product_id}`}
                className="similar-product-card"
                key={item.product_id}
              >

                <div className="similar-product-image">
                  {item.image ? (
                    <img
                      src={`${IMAGE_URL}/${item.image}`}
                      alt={item.product_name}
                    />
                  ) : (
                    <span>No Image</span>
                  )}
                  {item.condition_status && (
                    <span className="similar-condition">{item.condition_status}</span>
                  )}
                </div>

                <div className="similar-product-info">

                  <p className="similar-product-category">
                    {item.category}
                  </p>

                  <h3>{item.product_name}</h3>

                  <p className="similar-product-price">
                    NPR {item.price}
                  </p>

                </div>

              </Link>
            ))}

          </div>

        </section>
      )}

    </div>
  );
}

export default ProductDetails;
