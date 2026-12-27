import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL } from "../services/config";

function LoginPage() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // ==============================
  // VALIDATION
  // ==============================

  const validateForm = () => {
    const newErrors = {};

    const emailValue = email.trim();

    if (!emailValue) {
      newErrors.email = "Email is required.";
    } else if (
      !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(emailValue)
    ) {
      newErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      newErrors.password = "Password is required.";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // ==============================
  // LOGIN
  // ==============================

  const handleLogin = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    const formData = new FormData();

    formData.append("email", email.trim().toLowerCase());
    formData.append("password", password);

    try {
      const response = await fetch(`${API_URL}/login`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      const data = await response.json();

      console.log("Login response:", data);

      if (!data.success) {
        setErrors({
          server: data.message || "Invalid email or password.",
        });

        return;
      }

      // Save logged-in user
      const user = {
        user_id: data.user_id,
        name: data.name,
        email: data.email,
        role: data.role,
      };

      localStorage.setItem("user", JSON.stringify(user));

      console.log("Logged in user:", user);

      alert("Login successful! 🎉");

      // SELLER
      if (data.role === "admin") {
        navigate("/admin-dashboard");
        return;
      }

      if (data.role === "seller") {
        navigate("/seller-dashboard");
        return;
      }

      // BUYER
      if (data.role === "buyer") {
        navigate("/marketplace");
        return;
      }

      setErrors({
        server: "Unknown account type.",
      });

    } catch (error) {
      console.error("Login error:", error);

      setErrors({
        server:
          "Unable to connect to the server. Please try again later.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      <div className="login-container">

        <h1>Login</h1>

        <p>Welcome back to KLOSET</p>

        <form onSubmit={handleLogin} noValidate>

          {/* EMAIL */}

          <label>Email</label>

          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);

              if (errors.email || errors.server) {
                setErrors((prev) => ({
                  ...prev,
                  email: "",
                  server: "",
                }));
              }
            }}
            className={errors.email ? "input-error" : ""}
          />

          {errors.email && (
            <span className="validation-error">
              {errors.email}
            </span>
          )}


          {/* PASSWORD */}

          <label>Password</label>

          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);

              if (errors.password || errors.server) {
                setErrors((prev) => ({
                  ...prev,
                  password: "",
                  server: "",
                }));
              }
            }}
            className={errors.password ? "input-error" : ""}
          />

          {errors.password && (
            <span className="validation-error">
              {errors.password}
            </span>
          )}


          {/* SERVER ERROR */}

          {errors.server && (
            <div className="server-error">
              {errors.server}
            </div>
          )}


          {/* LOGIN BUTTON */}

          <button
            type="submit"
            disabled={loading}
          >
            {loading ? "Logging in..." : "Login"}
          </button>

        </form>

        <p className="register-link">
          Don't have an account?{" "}

          <span onClick={() => navigate("/register")}>
            Register
          </span>

        </p>

      </div>

    </div>
  );
}

export default LoginPage;