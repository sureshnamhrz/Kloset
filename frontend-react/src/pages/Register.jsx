import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL } from "../services/config";

function Register() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("buyer");

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // =========================================================
  // VALIDATE INDIVIDUAL FIELD
  // =========================================================

  const validateField = (field, value) => {
    let error = "";

    // -------------------------
    // NAME
    // -------------------------

    if (field === "name") {
      const nameValue = value.trim();

      if (nameValue && !/^[A-Za-z]/.test(nameValue)) {
        error = "Name must start with a letter.";
      } else if (nameValue && !/^[A-Za-z][A-Za-z ]*$/.test(nameValue)) {
        error = "Name can only contain letters and spaces.";
      }
    }

    // -------------------------
    // EMAIL
    // -------------------------

    if (field === "email") {
      const emailValue = value.trim();

      if (
        emailValue &&
        !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(
          emailValue
        )
      ) {
        error = "Please enter a valid email address.";
      }
    }

    // -------------------------
    // PHONE
    // -------------------------

    if (field === "phone") {
      if (value && !/^9/.test(value)) {
        error = "Phone number must start with 9.";
      } else if (value && !/^9\d{0,9}$/.test(value)) {
        error = "Phone number can only contain 10 digits.";
      } else if (value.length > 0 && value.length < 10) {
        error = "Phone number must contain exactly 10 digits.";
      }
    }

    // -------------------------
    // PASSWORD
    // -------------------------

    if (field === "password") {
      if (value && value.length < 8) {
        error = "Password must be at least 8 characters long.";
      }
    }

    return error;
  };

  // =========================================================
  // HANDLE NAME
  // =========================================================

  const handleNameChange = (e) => {
    const value = e.target.value;

    setName(value);

    const error = validateField("name", value);

    setErrors((prev) => ({
      ...prev,
      name: error,
      server: "",
    }));
  };

  // =========================================================
  // HANDLE EMAIL
  // =========================================================

  const handleEmailChange = (e) => {
    const value = e.target.value;

    setEmail(value);

    const error = validateField("email", value);

    setErrors((prev) => ({
      ...prev,
      email: error,
      server: "",
    }));
  };

  // =========================================================
  // HANDLE PHONE
  // =========================================================

  const handlePhoneChange = (e) => {
    const value = e.target.value;

    // Only allow numbers
    if (!/^\d*$/.test(value)) {
      return;
    }

    // Maximum 10 digits
    if (value.length > 10) {
      return;
    }

    setPhone(value);

    const error = validateField("phone", value);

    setErrors((prev) => ({
      ...prev,
      phone: error,
      server: "",
    }));
  };

  // =========================================================
  // HANDLE PASSWORD
  // =========================================================

  const handlePasswordChange = (e) => {
    const value = e.target.value;

    setPassword(value);

    const error = validateField("password", value);

    setErrors((prev) => ({
      ...prev,
      password: error,
      server: "",
    }));
  };

  // =========================================================
  // VALIDATE ENTIRE FORM
  // =========================================================

  const validateForm = () => {
    const newErrors = {};

    // NAME
    const nameValue = name.trim();

    if (!nameValue) {
      newErrors.name = "Name is required.";
    } else {
      const nameError = validateField("name", name);

      if (nameError) {
        newErrors.name = nameError;
      }
    }

    // EMAIL
    const emailValue = email.trim();

    if (!emailValue) {
      newErrors.email = "Email is required.";
    } else {
      const emailError = validateField("email", email);

      if (emailError) {
        newErrors.email = emailError;
      }
    }

    // PHONE
    if (!phone) {
      newErrors.phone = "Phone number is required.";
    } else {
      const phoneError = validateField("phone", phone);

      if (phoneError) {
        newErrors.phone = phoneError;
      }
    }

    // PASSWORD
    if (!password) {
      newErrors.password = "Password is required.";
    } else {
      const passwordError = validateField("password", password);

      if (passwordError) {
        newErrors.password = passwordError;
      }
    }

    // ROLE
    if (!role) {
      newErrors.role = "Please select an account type.";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // =========================================================
  // REGISTER
  // =========================================================

  const handleRegister = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    const formData = new FormData();

    formData.append("name", name.trim());
    formData.append("email", email.trim().toLowerCase());
    formData.append("phone", phone.trim());
    formData.append("password", password);
    formData.append("role", role);

    try {
      const response = await fetch(`${API_URL}/register`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      const data = await response.json();

      console.log("Register response:", data);

      if (data.success) {
        alert("Account created successfully! 🎉");
        navigate("/login");
      } else {
        setErrors({
          server: data.message || "Registration failed.",
        });
      }
    } catch (error) {
      console.error("Register error:", error);

      setErrors({
        server: "Unable to connect to the server.",
      });
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // PAGE
  // =========================================================

  return (
    <div className="register-page">

      <div className="register-container">

        <h1>Create Account</h1>

        <p>Join KLOSET today</p>

        <form onSubmit={handleRegister} noValidate>

          {/* ================= NAME ================= */}

          <label>Name</label>

          <input
            type="text"
            value={name}
            onChange={handleNameChange}
            placeholder="Enter your name"
            className={errors.name ? "input-error" : ""}
          />

          {errors.name && (
            <span className="validation-error">
              {errors.name}
            </span>
          )}


          {/* ================= EMAIL ================= */}

          <label>Email</label>

          <input
            type="email"
            value={email}
            onChange={handleEmailChange}
            placeholder="Enter your email"
            className={errors.email ? "input-error" : ""}
          />

          {errors.email && (
            <span className="validation-error">
              {errors.email}
            </span>
          )}


          {/* ================= PHONE ================= */}

          <label>Phone Number</label>

          <input
            type="tel"
            value={phone}
            onChange={handlePhoneChange}
            placeholder="98XXXXXXXX"
            maxLength="10"
            className={errors.phone ? "input-error" : ""}
          />

          {errors.phone && (
            <span className="validation-error">
              {errors.phone}
            </span>
          )}


          {/* ================= PASSWORD ================= */}

          <label>Password</label>

          <input
            type="password"
            value={password}
            onChange={handlePasswordChange}
            placeholder="Enter at least 8 characters"
            className={errors.password ? "input-error" : ""}
          />

          {errors.password && (
            <span className="validation-error">
              {errors.password}
            </span>
          )}


          {/* ================= ACCOUNT TYPE ================= */}

          <label>Account Type</label>

          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="buyer">Buyer</option>
            <option value="seller">Seller</option>
          </select>


          {/* ================= SERVER ERROR ================= */}

          {errors.server && (
            <div className="server-error">
              {errors.server}
            </div>
          )}


          {/* ================= BUTTON ================= */}

          <button
            type="submit"
            disabled={loading}
          >
            {loading ? "Creating Account..." : "Register"}
          </button>

        </form>

        <p className="login-link">
          Already have an account?{" "}
          <span onClick={() => navigate("/login")}>
            Login
          </span>
        </p>

      </div>

    </div>
  );
}

export default Register;