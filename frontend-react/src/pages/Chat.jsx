import { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";

import { API_URL, IMAGE_URL } from "../services/config";
import "./Chat.css";

function Chat() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const conversationId = searchParams.get("conversation_id");

  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [conversation, setConversation] = useState(null);

  // Conversation list
  const [conversations, setConversations] = useState([]);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // ============================================================
  // GET CURRENT USER
  // ============================================================

  const storedUser = localStorage.getItem("user");

  let user = null;

  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch {
    user = null;
  }

  // ============================================================
  // FORMAT TIME
  // ============================================================

  const formatTime = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "";
    }

    return parsedDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ============================================================
  // FORMAT CONVERSATION DATE
  // ============================================================

  const formatConversationDate = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "";
    }

    const now = new Date();

    const isToday =
      parsedDate.toDateString() === now.toDateString();

    if (isToday) {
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
  // SCROLL TO BOTTOM
  // ============================================================

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
      });
    }, 50);
  };

  // ============================================================
  // LOAD ALL CONVERSATIONS
  // ============================================================

  const loadConversations = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API_URL}/conversations`,
        {
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load conversations."
        );
      }

      /*
       * IMPORTANT:
       *
       * This only contains conversations that already exist
       * for the logged-in user.
       *
       * It does NOT load every marketplace product.
       */
      setConversations(data.conversations || []);
    } catch (err) {
      console.error("Conversation list error:", err);

      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // LOAD SINGLE CONVERSATION
  // ============================================================

  const loadConversation = async () => {
    try {
      const response = await fetch(
        `${API_URL}/conversations`,
        {
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load conversation."
        );
      }

      const found = (data.conversations || []).find(
        (item) =>
          String(item.conversation_id) ===
          String(conversationId)
      );

      if (!found) {
        throw new Error("Conversation not found.");
      }

      setConversation(found);
    } catch (err) {
      console.error("Conversation error:", err);

      setError(err.message);
    }
  };

  // ============================================================
  // LOAD MESSAGES
  // ============================================================

  const loadMessages = async (initialLoad = false) => {
    try {
      const response = await fetch(
        `${API_URL}/messages?conversation_id=${conversationId}`,
        {
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load messages."
        );
      }

      setMessages(data.messages || []);

      if (initialLoad) {
        setLoading(false);
      }

      scrollToBottom();
    } catch (err) {
      console.error("Messages error:", err);

      if (initialLoad) {
        setError(err.message);
        setLoading(false);
      }
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    // ----------------------------------------------------------
    // NO CONVERSATION ID
    // → SHOW ONLY EXISTING CONVERSATIONS
    // ----------------------------------------------------------

    if (!conversationId) {
      loadConversations();
      return;
    }

    // ----------------------------------------------------------
    // CONVERSATION ID EXISTS
    // → LOAD INDIVIDUAL CHAT
    // ----------------------------------------------------------

    setLoading(true);
    setError("");

    loadConversation();
    loadMessages(true);

    // Refresh messages every 3 seconds
    const interval = setInterval(() => {
      loadMessages(false);
    }, 3000);

    return () => clearInterval(interval);

  }, [conversationId]);

  // ============================================================
  // SEND MESSAGE
  // ============================================================

  const sendMessage = async (e) => {
    e.preventDefault();

    const text = messageText.trim();

    if (!text || sending) return;

    setSending(true);

    try {
      const response = await fetch(
        `${API_URL}/messages/send`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            conversation_id: Number(conversationId),
            message_text: text,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to send message."
        );
      }

      setMessageText("");

      await loadMessages(false);

      textareaRef.current?.focus();

    } catch (err) {
      console.error("Send message error:", err);

      alert(err.message);

    } finally {
      setSending(false);
    }
  };

  // ============================================================
  // ENTER TO SEND
  // ============================================================

  const handleKeyDown = (e) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey
    ) {
      e.preventDefault();

      if (
        messageText.trim() &&
        !sending
      ) {
        sendMessage(e);
      }
    }
  };

  // ============================================================
  // OPEN CONVERSATION
  // ============================================================

  const openConversation = (id) => {
    navigate(
      `/chat?conversation_id=${id}`
    );
  };

  // ============================================================
  // BACK TO INBOX
  // ============================================================

  const backToInbox = () => {
    navigate("/chat");
  };

  // ============================================================
  // NOT LOGGED IN
  // ============================================================

  if (!user) {
    return (
      <div className="chat-page">

        <div className="chat-empty">

          <div className="chat-empty-icon">
            💬
          </div>

          <h2>
            Please login first
          </h2>

          <p>
            You need to be logged in to access
            your conversations.
          </p>

          <button
            onClick={() => navigate("/login")}
          >
            Login
          </button>

        </div>

      </div>
    );
  }

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="chat-page">

        <div className="chat-container">

          <div className="chat-loading">

            <div className="chat-loading-spinner"></div>

            <p>
              Loading messages...
            </p>

          </div>

        </div>

      </div>
    );
  }

  // ============================================================
  // ERROR
  // ============================================================

  if (error) {
    return (
      <div className="chat-page">

        <div className="chat-empty">

          <div className="chat-empty-icon">
            ⚠️
          </div>

          <h2>
            Something went wrong
          </h2>

          <p>
            {error}
          </p>

          <button
            onClick={() => {
              setError("");

              if (conversationId) {
                loadConversation();
                loadMessages(true);
              } else {
                loadConversations();
              }
            }}
          >
            Try Again
          </button>

        </div>

      </div>
    );
  }

  // ============================================================
  // INBOX / CONVERSATION LIST
  // ============================================================

  if (!conversationId) {
    return (
      <div className="chat-page">

        <div className="chat-container conversation-list-container">

          {/* ====================================================
              HEADER
          ==================================================== */}

          <div className="conversation-list-header">

            <div>

              <h1>
                Messages
              </h1>

              <p>
                Your conversations
              </p>

            </div>

            <div className="conversation-count">
              {conversations.length}
            </div>

          </div>


          {/* ====================================================
              NO CONVERSATIONS
          ==================================================== */}

          {conversations.length === 0 ? (

            <div className="chat-empty conversation-empty">

              <div className="chat-empty-icon">
                💬
              </div>

              <h2>
                No conversations yet
              </h2>

              <p>
                Start a conversation with a seller
                about an item you're interested in.
              </p>

              <button
                onClick={() =>
                  navigate("/marketplace")
                }
              >
                Browse Marketplace
              </button>

            </div>

          ) : (

            /* ==================================================
               EXISTING CONVERSATIONS ONLY
            ================================================== */

            <div className="conversation-list">

              {conversations.map((item) => (

                <button
                  key={item.conversation_id}
                  className="conversation-card"
                  onClick={() =>
                    openConversation(
                      item.conversation_id
                    )
                  }
                >

                  {/* ==================================================
                      PRODUCT IMAGE
                  ================================================== */}

                  <div className="conversation-image">

                    {item.image ? (

                      <img
                        src={`${IMAGE_URL}/${item.image}`}
                        alt={
                          item.product_name ||
                          "Product"
                        }
                      />

                    ) : (

                      <div className="conversation-no-image">
                        👗
                      </div>

                    )}

                  </div>


                  {/* ==================================================
                      CONVERSATION CONTENT
                  ================================================== */}

                  <div className="conversation-content">

                    {/* USER + DATE */}

                    <div className="conversation-top">

                      <h3>
                        {item.other_user_name ||
                          "User"}
                      </h3>

                      <span>
                        {formatConversationDate(
                          item.last_message_at ||
                          item.updated_at
                        )}
                      </span>

                    </div>


                    {/* PRODUCT */}

                    <div className="conversation-product">

                      {item.product_name ||
                        "Product"}

                    </div>


                    {/* ==================================================
                        LATEST MESSAGE PREVIEW
                    ================================================== */}

                    <div className="conversation-bottom">

                      <span className="conversation-message-preview">

                        {item.last_message
                          ? item.last_message
                          : "Start a conversation"}

                      </span>

                      <span className="conversation-price">

                        NPR{" "}
                        {Number(
                          item.price || 0
                        ).toLocaleString()}

                      </span>

                    </div>

                  </div>


                  {/* ==================================================
                      ARROW
                  ================================================== */}

                  <div className="conversation-arrow">
                    →
                  </div>

                </button>

              ))}

            </div>

          )}

        </div>

      </div>
    );
  }

  // ============================================================
  // MAIN CHAT
  // ============================================================

  return (
    <div className="chat-page">

      <div className="chat-container">

        {/* =====================================================
            CHAT HEADER
        ====================================================== */}

        <div className="chat-header">

          <button
            className="chat-back-button"
            onClick={backToInbox}
            aria-label="Back to messages"
            title="Back to messages"
          >
            ←
          </button>


          <div className="chat-product-image">

            {conversation?.image ? (

              <img
                src={`${IMAGE_URL}/${conversation.image}`}
                alt={
                  conversation.product_name ||
                  "Product"
                }
              />

            ) : (

              <div className="chat-no-image">
                <span>👗</span>
              </div>

            )}

          </div>


          <div className="chat-header-info">

            <h2>
              {conversation?.other_user_name ||
                "User"}
            </h2>

            <p
              className="chat-product-name"
              title={conversation?.product_name}
            >
              {conversation?.product_name ||
                "Product"}
            </p>

            <span className="chat-product-price">

              NPR{" "}
              {Number(
                conversation?.price || 0
              ).toLocaleString()}

            </span>

          </div>

        </div>


        {/* =====================================================
            PRODUCT BAR
        ====================================================== */}

        <div className="chat-product-bar">

          <div>

            <span className="chat-product-label">
              ABOUT THIS ITEM
            </span>

            <p>
              You're chatting about this listing.
            </p>

          </div>


          {conversation?.product_id && (

            <button
              className="view-product-button"
              onClick={() =>
                navigate(
                  `/product/${conversation.product_id}`
                )
              }
            >
              View Item
            </button>

          )}

        </div>


        {/* =====================================================
            MESSAGES
        ====================================================== */}

        <div className="messages-container">

          {messages.length === 0 ? (

            <div className="no-messages">

              <div className="no-messages-icon">
                💬
              </div>

              <h3>
                Start the conversation
              </h3>

              <p>
                Ask about the item's availability,
                condition, delivery, or price.
              </p>

            </div>

          ) : (

            <>

              <div className="chat-date-label">
                Conversation
              </div>

              {messages.map((message) => (

                <div
                  key={message.message_id}
                  className={`message-row ${
                    message.is_mine
                      ? "mine"
                      : "theirs"
                  }`}
                >

                  <div className="message-bubble">

                    {!message.is_mine && (

                      <span className="message-sender">
                        {message.sender_name}
                      </span>

                    )}

                    <p>
                      {message.message_text}
                    </p>

                    <div className="message-meta">

                      <span className="message-time">

                        {formatTime(
                          message.created_at
                        )}

                      </span>


                      {message.is_mine && (

                        <span className="message-status">

                          {message.is_read
                            ? "✓✓"
                            : "✓"}

                        </span>

                      )}

                    </div>

                  </div>

                </div>

              ))}

            </>

          )}

          <div ref={messagesEndRef} />

        </div>


        {/* =====================================================
            MESSAGE INPUT
        ====================================================== */}

        <form
          className="message-form"
          onSubmit={sendMessage}
        >

          <button
            type="button"
            className="attachment-button"
            title="Attachments coming soon"
            onClick={() =>
              alert(
                "File attachments will be added next."
              )
            }
          >
            +
          </button>


          <textarea
            ref={textareaRef}
            className="message-input"
            placeholder="Write a message..."
            value={messageText}
            onChange={(e) =>
              setMessageText(e.target.value)
            }
            onKeyDown={handleKeyDown}
            disabled={sending}
            maxLength={5000}
            rows={1}
          />


          <button
            type="submit"
            className="send-button"
            disabled={
              !messageText.trim() ||
              sending
            }
          >
            {sending ? "..." : "Send"}
          </button>

        </form>


        <div className="message-hint">
          Press Enter to send · Shift + Enter for a new line
        </div>

      </div>

    </div>
  );
}

export default Chat;