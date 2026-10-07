import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { API_URL } from "../services/config";

function EsewaPayment() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const orderId = searchParams.get("order_id");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const startPayment = async () => {
      if (!orderId) {
        setError("Order ID is missing.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/payment/esewa/initiate`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              order_id: Number(orderId),
            }),
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          if (data.login_required) {
            navigate("/login");
            return;
          }

          setError(
            data.message ||
              "Unable to start eSewa payment."
          );

          setLoading(false);
          return;
        }

        // --------------------------------------------------
        // Create hidden form
        // --------------------------------------------------

        const form = document.createElement("form");

        form.method = "POST";
        form.action = data.payment_url;

        Object.entries(data.form_data).forEach(
          ([key, value]) => {
            const input =
              document.createElement("input");

            input.type = "hidden";
            input.name = key;
            input.value = value;

            form.appendChild(input);
          }
        );

        document.body.appendChild(form);

        // Automatically send user to eSewa
        form.submit();
      } catch (error) {
        console.error(
          "eSewa payment error:",
          error
        );

        setError(
          "Unable to connect to the payment server."
        );

        setLoading(false);
      }
    };

    startPayment();
  }, [orderId, navigate]);

  return (
    <div
      style={{
        minHeight: "70vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
        background: "#FCFAF4",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "500px",
          textAlign: "center",
          background: "#F7F0D8",
          padding: "40px",
          borderRadius: "18px",
        }}
      >
        {loading && !error ? (
          <>
            <h1>Redirecting to eSewa...</h1>

            <p>
              Please wait while we securely
              prepare your payment.
            </p>
          </>
        ) : (
          <>
            <h1>Payment Error</h1>

            <p>{error}</p>

            <button
              onClick={() =>
                navigate("/my-orders")
              }
              style={{
                marginTop: "20px",
                padding: "12px 24px",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                background: "#632F3D",
                color: "#FCFAF4",
              }}
            >
              Go to My Orders
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default EsewaPayment;