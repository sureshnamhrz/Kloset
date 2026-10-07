import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";

function ProductDetails() {
  const navigate = useNavigate();

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const { id } = useParams();

  const [product, setProduct] = useState(null);
  const [images, setImages] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cartMessage, setCartMessage] = useState("");

  // =====================================================
  // GET PRODUCT DETAILS
  // =====================================================

  useEffect(() => {
    fetch(
      `${API_URL}/product-details?id=${id}`,
      { credentials: "include" }
    )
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

          // Select first image
          if (
            data.images &&
            data.images.length > 0
          ) {
            setSelectedImage(
              data.images[0].image
            );
          } else if (data.product.image) {
            // Fallback for old products
            setSelectedImage(
              data.product.image
            );
          }
        } else {
          setError(data.message);
        }

        setLoading(false);
      })

      .catch((error) => {
        console.error(
          "Product details error:",
          error
        );

        setError(
          "Unable to connect to the server."
        );

        setLoading(false);
      });
  }, [id]);

  // =====================================================
  // ADD TO CART
  // =====================================================

  const addToCart = () => {
    // Not logged in
    if (!user) {
      navigate("/login");
      return;
    }

    // Seller cannot buy their own product
    if (
      user.role === "seller" &&
      Number(user.user_id) === Number(product.seller_id)
    ) {
      setCartMessage(
        "You cannot buy your own product."
      );
      return;
    }

    // Only buyers can add to cart
    if (user.role !== "buyer") {
      setCartMessage(
        "Please login as a buyer to purchase this item."
      );
      return;
    }

    fetch(
      `${API_URL}/cart/add`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        credentials: "include",

        body: JSON.stringify({
          product_id: product.product_id
        })
      }
    )
      .then((response) => response.json())

      .then((data) => {
        if (data.login_required) {
          navigate("/login");
          return;
        }

        if (data.success) {
          setCartMessage(
            "Product added to cart! 🛒"
          );
        } else {
          setCartMessage(
            data.message
          );
        }
      })

      .catch((error) => {
        console.error(
          "Add to cart error:",
          error
        );

        setCartMessage(
          "Unable to connect to the server."
        );
      });
  };

  // =====================================================
  // CHAT WITH SELLER
  // =====================================================

  const chatWithSeller = async () => {
    // Not logged in
    if (!user) {
      navigate("/login");
      return;
    }

    // Seller cannot chat with themselves
    if (
      Number(user.user_id) ===
      Number(product.seller_id)
    ) {
      setCartMessage(
        "You cannot chat with yourself."
      );
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/conversations/create`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          credentials: "include",

          body: JSON.stringify({
            product_id: product.product_id
          })
        }
      );

      const data = await response.json();

      if (data.login_required) {
        navigate("/login");
        return;
      }

      if (!response.ok || !data.success) {
        setCartMessage(
          data.message ||
          "Unable to start conversation."
        );
        return;
      }

      // Open chat page
      navigate(
        `/chat?conversation_id=${data.conversation_id}`
      );

    } catch (error) {
      console.error(
        "Chat error:",
        error
      );

      setCartMessage(
        "Unable to connect to the server."
      );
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
      Number(user.user_id) ===
        Number(product.seller_id)
    ) {
      setCartMessage(
        "You cannot buy your own product."
      );
      return;
    }

    if (user.role !== "buyer") {
      setCartMessage(
        "Please login as a buyer to purchase this item."
      );
      return;
    }

    // For now, go to checkout
    navigate(
      `/checkout/${product.product_id}`
    );
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="product-details-state">
        <h2>
          Loading product...
        </h2>
      </div>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error) {
    return (
      <div className="product-details-state">
        <h2>
          {error}
        </h2>
      </div>
    );
  }

  // =====================================================
  // PRODUCT
  // =====================================================

  return (
    <div className="product-details">

      {/* ===============================================
          PRODUCT IMAGES
      =============================================== */}

      <div className="details-gallery">

        {/* MAIN IMAGE */}

        <div className="details-main-image">

          {selectedImage ? (
            <img
              src={`${IMAGE_URL}/${selectedImage}`}
              alt={product.product_name}
            />
          ) : (
            <span>
              No Image
            </span>
          )}

        </div>

        {/* THUMBNAILS */}

        {images.length > 1 && (
          <div className="details-thumbnails">

            {images.map(
              (image, index) => (
                <button
                  type="button"
                  key={
                    image.image_id ||
                    index
                  }

                  className={`details-thumbnail ${
                    selectedImage ===
                    image.image
                      ? "active"
                      : ""
                  }`}

                  onClick={() =>
                    setSelectedImage(
                      image.image
                    )
                  }
                >
                  <img
                    src={`${IMAGE_URL}/${image.image}`}
                    alt={`${product.product_name} ${index + 1}`}
                  />
                </button>
              )
            )}

          </div>
        )}

      </div>

      {/* ===============================================
          PRODUCT INFORMATION
      =============================================== */}

      <div className="details-info">

        <p className="details-category">
          {product.category}
        </p>

        <h1>
          {product.product_name}
        </h1>

        <h2 className="details-price">
          NPR {product.price}
        </h2>

        <div className="details-divider">
        </div>

        <div className="details-meta">

          <p>
            <strong>
              Size
            </strong>

            <span>
              {product.size}
            </span>
          </p>

          <p>
            <strong>
              Condition
            </strong>

            <span>
              {product.condition_status}
            </span>
          </p>

          <p>
            <strong>
              Seller
            </strong>

            <span>
              @{product.seller_name}
            </span>
          </p>

        </div>

        {/* DESCRIPTION */}

        <div className="details-description">

          <h3>
            About this item
          </h3>

          <p>
            {product.description}
          </p>

        </div>

        {/* ===============================================
            PRODUCT ACTIONS
        =============================================== */}

        {user &&
        user.role === "seller" &&
        Number(user.user_id) ===
          Number(product.seller_id) ? (

          // SELLER OWNS THIS PRODUCT
          <button
            className="edit-product-button"
            onClick={() =>
              navigate(
                `/edit-product/${product.product_id}`
              )
            }
          >
            Edit Product
          </button>

        ) : (

          // BUYER / LOGGED OUT USER
          <div className="product-action-buttons">

            {/* CHAT */}

            <button
              className="chat-seller-button"
              onClick={chatWithSeller}
            >
              💬 Chat with Seller
            </button>

            {/* ADD TO CART */}

            <button
              className="add-cart-button"
              onClick={addToCart}
            >
              Add to Cart
            </button>

            {/* BUY NOW */}

            <button
              className="buy-now-button"
              onClick={buyNow}
            >
              Buy Now
            </button>

          </div>

        )}

        {/* CART / CHAT MESSAGE */}

        {cartMessage && (
          <p className="cart-message">
            {cartMessage}
          </p>
        )}

      </div>

    </div>
  );
}

export default ProductDetails;