import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";

function EditProduct() {
  const navigate = useNavigate();
  const { id } = useParams();

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [productName, setProductName] = useState("");
  const [description, setDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [size, setSize] = useState("");
  const [conditionStatus, setConditionStatus] = useState("");
  const [price, setPrice] = useState("");
  const [mainImage, setMainImage] = useState("");
  const [newImage, setNewImage] = useState(null);

  useEffect(() => {
    if (!user || user.role !== "seller") {
      setError("Only sellers can edit products.");
      setLoading(false);
      return;
    }

    fetch(`${API_URL}/product-details?id=${id}`, { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        if (data.success && data.product) {
          const p = data.product;

          if (Number(user.user_id) !== Number(p.seller_id)) {
            setError("This product does not belong to you.");
            setLoading(false);
            return;
          }

          setProductName(p.product_name);
          setDescription(p.description);
          setBrand(p.brand || "");
          setLocation(p.location || "");
          setCategory(p.category);
          setSize(p.size);
          setConditionStatus(p.condition_status);
          setPrice(p.price);
          setMainImage(p.image);
        } else {
          setError(data.message || "Product not found.");
        }

        setLoading(false);
      })
      .catch(() => {
        setError("Unable to connect to the server.");
        setLoading(false);
      });
  }, [id]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];

    if (!file) {
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      alert("Only JPG, PNG and WebP images are allowed.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("Each image must be less than 5 MB.");
      return;
    }

    setNewImage(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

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

    setSaving(true);

    const formData = new FormData();

    formData.append("product_id", id);
    formData.append("product_name", productName.trim());
    formData.append("description", description.trim());
    formData.append("brand", brand.trim());
    formData.append("location", location.trim());
    formData.append("category", category);
    formData.append("size", size);
    formData.append("condition_status", conditionStatus);
    formData.append("price", price);

    if (newImage) {
      formData.append("image", newImage);
    }

    try {
      const response = await fetch(`${API_URL}/products/update`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      const data = await response.json();

      if (data.success) {
        alert("Product updated successfully! 🎉");
        navigate("/my-products");
      } else {
        alert(data.message || "Unable to update product.");
      }
    } catch (err) {
      console.error("Update product error:", err);
      alert("Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="add-product-page">
        <div className="add-product-container">
          <h2>Loading product...</h2>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="add-product-page">
        <div className="add-product-container">
          <h1>Edit Product</h1>
          <p>{error}</p>
          <button className="back-button" onClick={() => navigate("/my-products")}>
            Back to My Products
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="add-product-page">
      <div className="add-product-container">

        <div className="add-product-header">
          <p className="add-product-eyebrow">MANAGE LISTINGS</p>
          <h1>Edit your product</h1>
        </div>

        <form className="add-product-form" onSubmit={handleSubmit}>

          <div className="form-section">
            <div className="form-section-header">
              <div>
                <h3>Main Photo</h3>
                <p className="section-description">
                  {newImage
                    ? "A new photo will replace the current main photo on save."
                    : "Optionally choose a new main photo."}
                </p>
              </div>
            </div>

            <div className="image-upload-grid">
              <div className="image-preview primary-image">
                <img
                  src={
                    newImage
                      ? URL.createObjectURL(newImage)
                      : `${IMAGE_URL}/${mainImage}`
                  }
                  alt="Main product photo"
                />
                <span className="primary-badge">Main Photo</span>
              </div>

              <label className="image-upload-box">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                />
                <span className="upload-plus">+</span>
                <span>Replace Photo</span>
              </label>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-header">
              <div>
                <h2>Item Information</h2>
                <p className="section-description">
                  Update the details of your listing.
                </p>
              </div>
            </div>

            <div className="form-group">
              <label>Product Name</label>
              <input
                type="text"
                placeholder="e.g. Black Tank Top"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Description</label>
              <textarea
                placeholder="Describe your item..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">Select Category</option>
                  <option value="Dresses">Dresses</option>
                  <option value="Tops">Tops</option>
                  <option value="Bottoms">Bottoms</option>
                  <option value="Jackets">Jackets</option>
                  <option value="Shoes">Shoes</option>
                  <option value="Accessories">Accessories</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="form-group">
                <label>Size</label>
                <select value={size} onChange={(e) => setSize(e.target.value)}>
                  <option value="">Select Size</option>
                  <option value="XS">XS</option>
                  <option value="S">S</option>
                  <option value="M">M</option>
                  <option value="L">L</option>
                  <option value="XL">XL</option>
                  <option value="XXL">XXL</option>
                  <option value="Free Size">Free Size</option>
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

            <div className="form-row">
              <div className="form-group">
                <label>Condition</label>
                <select
                  value={conditionStatus}
                  onChange={(e) => setConditionStatus(e.target.value)}
                >
                  <option value="">Select Condition</option>
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>

              <div className="form-group">
                <label>Price</label>
                <div className="price-input">
                  <h6>NPR</h6>
                  <input
                    type="number"
                    min="1"
                    placeholder="Enter price"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="form-submit-section">
            <button
              type="submit"
              className="add-product-submit"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Changes →"}
            </button>

            <button
              type="button"
              className="back-button"
              onClick={() => navigate("/my-products")}
            >
              ← Back to My Products
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}

export default EditProduct;