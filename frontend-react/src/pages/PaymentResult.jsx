import { useSearchParams, useNavigate } from "react-router-dom";

function PaymentResult() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const status = searchParams.get("status");
  const message =
    searchParams.get("message") ||
    "Payment processing completed.";

  const successful = status === "success";

  return (
    <div
      style={{
        minHeight: "70vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "40px 20px",
        background: "#FCFAF4",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "600px",
          textAlign: "center",
          background: "#F7F0D8",
          padding: "50px 30px",
          borderRadius: "20px",
        }}
      >
        <div
          style={{
            fontSize: "60px",
            marginBottom: "15px",
          }}
        >
          {successful ? "✓" : "×"}
        </div>

        <h1>
          {successful
            ? "Payment Successful!"
            : "Payment Failed"}
        </h1>

        <p>{message}</p>

        {successful ? (
          <button
            onClick={() => navigate("/my-orders")}
            style={{
              marginTop: "25px",
              padding: "13px 28px",
              border: "none",
              borderRadius: "8px",
              background: "#632F3D",
              color: "#FCFAF4",
              cursor: "pointer",
              fontSize: "16px",
            }}
          >
            View My Orders
          </button>
        ) : (
          <button
            onClick={() => navigate("/my-orders")}
            style={{
              marginTop: "25px",
              padding: "13px 28px",
              border: "none",
              borderRadius: "8px",
              background: "#632F3D",
              color: "#FCFAF4",
              cursor: "pointer",
              fontSize: "16px",
            }}
          >
            View My Orders
          </button>
        )}
      </div>
    </div>
  );
}

export default PaymentResult;