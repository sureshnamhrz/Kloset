import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL } from "../services/config";

import "./AddProduct.css";

function AddProduct() {
  const navigate = useNavigate();

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const [productName, setProductName] = useState("");
  const [description, setDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [size, setSize] = useState("");
  const [conditionStatus, setConditionStatus] = useState("");
  const [price, setPrice] = useState("");

  const [images, setImages] = useState([]);

  const [loading, setLoading] = useState(false);

  // =====================================================
  // HANDLE IMAGE SELECTION
  // =====================================================

  const handleImageChange = (e) => {
    const selectedFiles = Array.from(e.target.files);

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    const validFiles = selectedFiles.filter((file) =>
      allowedTypes.includes(file.type)
    );

    if (validFiles.length !== selectedFiles.length) {
      alert("Only JPG, PNG and WebP images are allowed.");
    }

    const sizeValidFiles = validFiles.filter(
      (file) => file.size <= 5 * 1024 * 1024
    );

    if (sizeValidFiles.length !== validFiles.length) {
      alert("Each image must be less than 5 MB.");
    }

    addImages(sizeValidFiles);

    // Allows selecting the same file again later
    e.target.value = "";
  };

  // =====================================================
  // ADD IMAGES
  // =====================================================

  const addImages = (newImages) => {
    setImages((prevImages) => {
      const combined = [...prevImages, ...newImages];

      // Maximum 3 images
      if (combined.length > 3) {
        alert("You can upload a maximum of 3 images.");
        return combined.slice(0, 3);
      }

      return combined;
    });
  };

  // =====================================================
  // REMOVE IMAGE
  // =====================================================

  const removeImage = (index) => {
    setImages((prevImages) =>
      prevImages.filter((_, i) => i !== index)
    );
  };

  // =====================================================
  // SUBMIT
  // =====================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!user) {
      alert("Please login first.");
      navigate("/login");
      return;
    }

    if (user.role !== "seller") {
      alert("Only sellers can add products.");
      return;
    }

    // Only ONE image is required
    if (images.length < 1) {
      alert("Please upload at least 1 photo of your product.");
      return;
    }

    if (
      !productName.trim() ||
      !description.trim() ||
      !category ||
      !size ||
      !conditionStatus ||
      !price
    ) {
      alert("Please fill in all fields.");
      return;
    }

    setLoading(true);

    const formData = new FormData();

    formData.append(
      "product_name",
      productName.trim()
    );

    formData.append(
      "description",
      description.trim()
    );

    formData.append("brand", brand.trim());
    formData.append("location", location.trim());
    formData.append("category", category);
    formData.append("size", size);
    formData.append(
      "condition_status",
      conditionStatus
    );
    formData.append("price", price);

    // Add 1–3 images
    images.forEach((image) => {
      formData.append("images[]", image);
    });

    try {
      const response = await fetch(
        `${API_URL}/products/add`,
        {
          method: "POST",
          body: formData,
          credentials: "include",
        }
      );

      const data = await response.json();

      console.log("Add product response:", data);

      if (data.success) {
        alert("Product added successfully! 🎉");

        setProductName("");
        setDescription("");
        setBrand("");
        setLocation("");
        setCategory("");
        setSize("");
        setConditionStatus("");
        setPrice("");
        setImages([]);

        navigate("/seller-dashboard");
      } else {
        if (data.limit_reached) {
          alert(
            "You have reached the 5-product limit.\n\nUpgrade to KLOSET Plus to list more products."
          );

          navigate("/closet-plus");
        } else {
          alert(
            data.message ||
              "Unable to add product."
          );
        }
      }
    } catch (error) {
      console.error(
        "Add product error:",
        error
      );

      alert(
        "Unable to connect to the server."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="add-product-page">

      <div className="add-product-container">

        {/* =========================
            HEADER
        ========================= */}

        <div className="add-product-header">

          <p className="add-product-eyebrow">
            SELL ON KLOSET
          </p>

          <h1>
            Give your clothes a second life.
          </h1>

        </div>


        {/* =========================
            FORM
        ========================= */}

        <form
          className="add-product-form"
          onSubmit={handleSubmit}
        >

          {/* =========================
              PRODUCT PHOTOS
          ========================= */}

          <div className="form-section">

            <div className="form-section-header">

              <div>
                <h3>Product Photos</h3>

                <p className="section-description">
                  Add 1 to 3 photos. The first photo will be
                  your main product photo.
                </p>
              </div>

              <span className="image-count">
                {images.length}/3
              </span>

            </div>


            <div className="image-upload-grid">

              {/* Existing images */}

              {images.map((image, index) => (

                <div
                  className={`image-preview ${
                    index === 0
                      ? "primary-image"
                      : ""
                  }`}
                  key={`${image.name}-${index}`}
                >

                  <img
                    src={URL.createObjectURL(image)}
                    alt={`Product ${index + 1}`}
                  />

                  {index === 0 && (
                    <span className="primary-badge">
                      Main Photo
                    </span>
                  )}

                  <button
                    type="button"
                    className="remove-image"
                    onClick={() =>
                      removeImage(index)
                    }
                  >
                    ×
                  </button>

                </div>

              ))}


              {/* Add image */}

              {images.length < 3 && (

                <label className="image-upload-box">

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleImageChange}
                  />

                  <span className="upload-plus">
                    +
                  </span>

                  <span>
                    Add Photo
                  </span>

                  <small>
                    {images.length === 0
                      ? "1 photo required"
                      : `${3 - images.length} photo${
                          3 - images.length === 1
                            ? ""
                            : "s"
                        } remaining`}
                  </small>

                </label>

              )}

            </div>

          </div>


          {/* =========================
              ITEM INFORMATION
          ========================= */}

          <div className="form-section">

            <div className="form-section-header">

              <div>

                <h2>
                  Item Information
                </h2>

                <p className="section-description">
                  Tell buyers a little about your item.
                </p>

              </div>

            </div>


            {/* Product Name */}

            <div className="form-group">

              <label>
                Product Name
              </label>

              <input
                type="text"
                placeholder="e.g. Black Tank Top"
                value={productName}
                onChange={(e) =>
                  setProductName(e.target.value)
                }
              />

            </div>


            {/* Description */}

            <div className="form-group">

              <label>
                Description
              </label>

              <textarea
                placeholder="Describe your item..."
                value={description}
                onChange={(e) =>
                  setDescription(e.target.value)
                }
              />

            </div>


            {/* Category / Size */}

            <div className="form-row">

              <div className="form-group">

                <label>
                  Category
                </label>

                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value)
                  }
                >

                  <option value="">
                    Select Category
                  </option>

                  <option value="Dresses">
                    Dresses
                  </option>

                  <option value="Tops">
                    Tops
                  </option>

                  <option value="Bottoms">
                    Bottoms
                  </option>

                  <option value="Jackets">
                    Jackets
                  </option>

                  <option value="Shoes">
                    Shoes
                  </option>

                  <option value="Accessories">
                    Accessories
                  </option>

                  <option value="Other">
                    Other
                  </option>

                </select>

              </div>


              <div className="form-group">

                <label>
                  Size
                </label>

                <select
                  value={size}
                  onChange={(e) =>
                    setSize(e.target.value)
                  }
                >

                  <option value="">
                    Select Size
                  </option>

                  <option value="XS">
                    XS
                  </option>

                  <option value="S">
                    S
                  </option>

                  <option value="M">
                    M
                  </option>

                  <option value="L">
                    L
                  </option>

                  <option value="XL">
                    XL
                  </option>

                  <option value="XXL">
                    XXL
                  </option>

                  <option value="Free Size">
                    Free Size
                  </option>

                </select>

              </div>

            </div>


            <div className="form-row">
              <div className="form-group">
                <label>Brand (optional)</label>
                <input type="text" maxLength="80" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Zara" />
              </div>
              <div className="form-group">
                <label>Location</label>
                <input type="text" maxLength="100" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Lalitpur" />
              </div>
            </div>

            {/* Condition / Price */}

            <div className="form-row">

              <div className="form-group">

                <label>
                  Condition
                </label>

                <select
                  value={conditionStatus}
                  onChange={(e) =>
                    setConditionStatus(e.target.value)
                  }
                >

                  <option value="">
                    Select Condition
                  </option>

                  <option value="New">
                    New
                  </option>

                  <option value="Like New">
                    Like New
                  </option>

                  <option value="Good">
                    Good
                  </option>

                  <option value="Fair">
                    Fair
                  </option>

                </select>

              </div>


              <div className="form-group">

                <label>
                  Price
                </label>

                <div className="price-input">

                  <h6>NPR</h6>

                  <input
                    type="number"
                    min="1"
                    placeholder="Enter price"
                    value={price}
                    onChange={(e) =>
                      setPrice(e.target.value)
                    }
                  />

                </div>

              </div>

            </div>

          </div>


          {/* =========================
              SUBMIT
          ========================= */}

          <div className="form-submit-section">

            <button
              type="submit"
              className="add-product-submit"
              disabled={loading}
            >
              {loading
                ? "Listing Product..."
                : "List Item →"}
            </button>

            <button
              type="button"
              className="back-button"
              onClick={() =>
                navigate("/seller-dashboard")
              }
            >
              ← Back to Dashboard
            </button>

          </div>

        </form>

      </div>

    </div>
  );
}

export default AddProduct;