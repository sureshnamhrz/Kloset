import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";
import "./SellerDashboard.css";

function SellerDashboard() {
  const navigate = useNavigate();

  const storedUser = localStorage.getItem("user");

  let user = null;

  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch {
    user = null;
  }

  const [conversations, setConversations] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState("");

  // ============================================================
  // LOAD SELLER CONVERSATIONS
  // ============================================================

  const loadConversations = async () => {
    if (!user || user.role !== "seller") return;

    try {
      setMessagesLoading(true);
      setMessagesError("");

      const response = await fetch(`${API_URL}/conversations`, {
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load messages."
        );
      }

      setConversations(data.conversations || []);
    } catch (error) {
      console.error("Conversation loading error:", error);

      setMessagesError(
        error.message || "Unable to load messages."
      );
    } finally {
      setMessagesLoading(false);
    }
  };

  // ============================================================
  // LOAD MESSAGES WHEN SELLER ENTERS DASHBOARD
  // ============================================================

  useEffect(() => {
    if (!user || user.role !== "seller") return;

    loadConversations();

    // Refresh conversations every 5 seconds
    const interval = setInterval(() => {
      loadConversations();
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // ============================================================
  // FORMAT TIME
  // ============================================================

  const formatConversationTime = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "";
    }

    const now = new Date();

    const sameDay =
      parsedDate.toDateString() === now.toDateString();

    if (sameDay) {
      return parsedDate.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    return parsedDate.toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  };

  // ============================================================
  // OPEN CHAT
  // ============================================================

  const openConversation = (conversationId) => {
    navigate(
      `/chat?conversation_id=${conversationId}`
    );
  };

  // ============================================================
  // NOT LOGGED IN / NOT SELLER
  // ============================================================

  if (!user || user.role !== "seller") {
    return (
      <div className="seller-dashboard-page">
        <div className="seller-login-card">

          <span className="seller-eyebrow">
            SELL ON KLOSET
          </span>

          <h1>
            Start selling on KLOSET.
          </h1>

          <p>
            You must be logged in as a seller to access
            your seller dashboard.
          </p>

          <button
            className="seller-primary-button"
            onClick={() => navigate("/login")}
          >
            Login as Seller →
          </button>

          <button
            className="seller-secondary-button"
            onClick={() => navigate("/register")}
          >
            Create a Seller Account
          </button>

        </div>
      </div>
    );
  }

  // ============================================================
  // SELLER DASHBOARD
  // ============================================================

  return (
    <div className="seller-dashboard-page">

      {/* ======================================================
          HERO
      ======================================================= */}

      <section className="seller-dashboard-hero">

        <div className="seller-hero-content">

          <span className="seller-eyebrow">
            SELL ON KLOSET
          </span>

          <h1>
            Give your clothes
            <br />
            <span>a second life.</span>
          </h1>

          <p>
            Turn the pieces you no longer wear into
            someone's next favorite item.
          </p>

          <button
            className="seller-primary-button"
            onClick={() => navigate("/add-product")}
          >
            Start Selling →
          </button>{" "}
          <button className="seller-secondary-button" onClick={() => navigate("/seller-orders")}>
            View My Sales →
          </button>

        </div>

      </section>

      {/* ======================================================
          WELCOME
      ======================================================= */}

      <section className="seller-welcome">

        <div>

          <span className="seller-eyebrow">
            YOUR SELLER SPACE
          </span>

          <h2>
            Welcome back, {user.name} 👋
          </h2>

          <p>
            Manage your listings, connect with buyers,
            and grow your presence on KLOSET.
          </p>

        </div>

      </section>

      {/* ======================================================
          SELLER ACTIONS
      ======================================================= */}

      <section className="seller-action-section">

        <div className="seller-action-grid">

          {/* ADD PRODUCT */}

          <div className="seller-dashboard-card featured">

            <span className="seller-card-number">
              01
            </span>

            <h3>
              List an Item
            </h3>

            <p>
              Have clothes you no longer wear?
              Create a listing and put them up for sale.
            </p>

            <button
              onClick={() => navigate("/add-product")}
            >
              Add New Item →
            </button>

          </div>

          {/* MY PRODUCTS */}

          <div className="seller-dashboard-card">

            <span className="seller-card-number">
              02
            </span>

            <h3>
              My Listings
            </h3>

            <p>
              View, manage and edit the products
              you've listed on KLOSET.
            </p>

            <button
              onClick={() => navigate("/my-products")}
            >
              View My Listings →
            </button>

          </div>

          {/* MARKETPLACE */}

          <div className="seller-dashboard-card">

            <span className="seller-card-number">
              03
            </span>

            <h3>
              Marketplace
            </h3>

            <p>
              See your products alongside other
              pre-loved fashion on KLOSET.
            </p>

            <button
              onClick={() => navigate("/marketplace")}
            >
              View Marketplace →
            </button>

          </div>

          {/* KLOSET PLUS */}

          <div className="seller-dashboard-card">

            <span className="seller-card-number">
              04
            </span>

            <h3>
              KLOSET Plus
            </h3>

            <p>
              List more products and get additional
              seller benefits with KLOSET Plus.
            </p>

            <button
              onClick={() => navigate("/closet-plus")}
            >
              Explore KLOSET Plus →
            </button>

          </div>

        </div>

      </section>

      {/* ======================================================
          SELLER MESSAGES
      ======================================================= */}

      <section className="seller-messages-section">

        <div className="seller-messages-heading">

          <div>

            <span className="seller-eyebrow">
              BUYER CONNECTIONS
            </span>

            <h2>
              Messages
            </h2>

            <p>
              Reply to buyers who are interested in your items.
            </p>

          </div>

          <button
            className="seller-refresh-button"
            onClick={loadConversations}
            disabled={messagesLoading}
          >
            {messagesLoading ? "Refreshing..." : "Refresh"}
          </button>

        </div>

        {/* ==================================================
            LOADING
        =================================================== */}

        {messagesLoading && conversations.length === 0 && (
          <div className="seller-messages-state">
            <div className="seller-message-spinner"></div>
            <p>Loading your messages...</p>
          </div>
        )}

        {/* ==================================================
            ERROR
        =================================================== */}

        {!messagesLoading && messagesError && (
          <div className="seller-messages-state error">

            <div className="seller-state-icon">
              ⚠️
            </div>

            <h3>
              Unable to load messages
            </h3>

            <p>
              {messagesError}
            </p>

            <button
              onClick={loadConversations}
            >
              Try Again
            </button>

          </div>
        )}

        {/* ==================================================
            NO MESSAGES
        =================================================== */}

        {!messagesLoading &&
          !messagesError &&
          conversations.length === 0 && (
            <div className="seller-messages-state">

              <div className="seller-state-icon">
                💬
              </div>

              <h3>
                No messages yet
              </h3>

              <p>
                When buyers contact you about your products,
                their conversations will appear here.
              </p>

            </div>
          )}

        {/* ==================================================
            CONVERSATIONS
        =================================================== */}

        {conversations.length > 0 && (

          <div className="seller-conversations-list">

            {conversations.map((conversation) => (

              <button
                key={conversation.conversation_id}
                className="seller-conversation-card"
                onClick={() =>
                  openConversation(
                    conversation.conversation_id
                  )
                }
              >

                {/* PRODUCT IMAGE */}

                <div className="seller-conversation-image">

                  {conversation.image ? (
                    <img
                      src={`${IMAGE_URL}/${conversation.image}`}
                      alt={
                        conversation.product_name ||
                        "Product"
                      }
                    />
                  ) : (
                    <span>
                      👗
                    </span>
                  )}

                </div>

                {/* CONVERSATION CONTENT */}

                <div className="seller-conversation-content">

                  <div className="seller-conversation-top">

                    <h3>
                      {conversation.other_user_name ||
                        "Buyer"}
                    </h3>

                    <span>
                      {formatConversationTime(
                        conversation.updated_at ||
                        conversation.created_at
                      )}
                    </span>

                  </div>

                  <p className="seller-conversation-product">
                    {conversation.product_name ||
                      "Product"}
                  </p>

                  <p className="seller-conversation-message">
                    Open conversation to view messages
                    and reply to this buyer.
                  </p>

                </div>

                {/* ARROW */}

                <div className="seller-conversation-arrow">
                  →
                </div>

              </button>

            ))}

          </div>

        )}

      </section>

      {/* ======================================================
          HOW IT WORKS
      ======================================================= */}

      <section className="seller-how-section">

        <div className="seller-section-heading">

          <span className="seller-eyebrow">
            HOW IT WORKS
          </span>

          <h2>
            Selling on KLOSET is simple.
          </h2>

        </div>

        <div className="seller-steps">

          <div className="seller-step">

            <span>01</span>

            <h3>
              Create a listing
            </h3>

            <p>
              Add photos, details, condition and
              your asking price.
            </p>

          </div>

          <div className="seller-step">

            <span>02</span>

            <h3>
              Connect with buyers
            </h3>

            <p>
              Buyers can contact you directly
              about your listed items.
            </p>

          </div>

          <div className="seller-step">

            <span>03</span>

            <h3>
              Give it a new home
            </h3>

            <p>
              Sell your item and give your clothes
              another life.
            </p>

          </div>

        </div>

      </section>

      {/* ======================================================
          BOTTOM CTA
      ======================================================= */}

      <section className="seller-bottom-cta">

        <div>

          <span className="seller-eyebrow">
            READY TO SELL?
          </span>

          <h2>
            Your closet could be
            <br />
            someone else's find.
          </h2>

        </div>

        <button
          className="seller-primary-button"
          onClick={() => navigate("/add-product")}
        >
          List an Item →
        </button>

      </section>

    </div>
  );
}

export default SellerDashboard;