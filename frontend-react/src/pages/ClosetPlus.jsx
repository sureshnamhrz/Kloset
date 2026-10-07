 import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL } from "../services/config";

function ClosetPlus() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const user = JSON.parse(localStorage.getItem("user"));

  if (!user || user.role !== "seller") {
    return (
      <div className="plus-page">
        <div className="plus-container">

          <h1>🔒 KLOSET Plus</h1>

          <p>
            Only sellers can subscribe to KLOSET Plus.
          </p>

          <button onClick={() => navigate("/login")}>
            Login
          </button>

        </div>
      </div>
    );
  }

  const handleSubscribe = async () => {

    setLoading(true);

    try {

      const response = await fetch(
        `${API_URL}/subscribe`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const data = await response.json();

      console.log("Subscription response:", data);

      if (data.success) {

        alert(
          "KLOSET Plus activated successfully! 🎉"
        );

        navigate("/seller-dashboard");

      } else {

        alert(
          data.message ||
          "Unable to activate subscription."
        );

      }

    } catch (error) {

      console.error(
        "Subscription error:",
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
    <div className="plus-page">

      <div className="plus-container">

        <h1>✨ KLOSET Plus</h1>

        <p className="plus-subtitle">
          Sell more. Get noticed. Grow your closet.
        </p>

        <div className="plus-card">

          <h2>KLOSET Plus</h2>

          <div className="plus-price">
            NPR 500
            <span>/ month</span>
          </div>

          <ul>
            <li>✓ List more than 5 products</li>
            <li>✓ Priority product placement</li>
            <li>✓ Boost your products</li>
            <li>✓ Priority seller support</li>
            <li>✓ Better marketplace visibility</li>
          </ul>

          <button
            className="subscribe-button"
            onClick={handleSubscribe}
            disabled={loading}
          >
            {loading
              ? "Activating..."
              : "Subscribe to KLOSET Plus"}
          </button>

        </div>

        <button
          className="back-button"
          onClick={() =>
            navigate("/seller-dashboard")
          }
        >
          Back to Dashboard
        </button>

      </div>

    </div>
  );
}

export default ClosetPlus;