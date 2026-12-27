
import { useEffect, useState, useCallback, useMemo } from "react";
import { API_URL } from "../services/config";
import "./AdminUser.css";

function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);

  // HELPERS

  const getUserID = (user) => user.user_id ?? user.id;

  const getUserName = (user) => {
    if (user.name) return user.name;

    return (
      `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
      user.username ||
      "Unnamed User"
    );
  };

  // Your Go backend uses account_status, not status.
  const getUserStatus = (user) =>
    String(user.account_status || "active").toLowerCase();

  const isBlocked = (user) =>
    ["blocked", "suspended", "inactive"].includes(getUserStatus(user));

  const isAdmin = (user) =>
    String(user.role || "").toLowerCase() === "admin";

  const formatDate = (date) => {
    if (!date) return "Not available";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "Not available";

    return parsed.toLocaleDateString();
  };

  // FETCH USERS FROM GO BACKEND

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const res = await fetch(`${API_URL}/admin?view=users`, {
        credentials: "include",
      });

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("Your session has expired. Please log in again.");
        }

        if (res.status === 403) {
          throw new Error("You do not have administrator permission.");
        }

        throw new Error(`Unable to load users. Server error: ${res.status}`);
      }

      const data = await res.json();

      // Your Go backend returns { success: true, rows: [...] }
      setUsers(Array.isArray(data.rows) ? data.rows : []);

    } catch (err) {
      console.error("Admin users error:", err);
      setError(err.message || "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // USER STATISTICS

  const stats = useMemo(() => {
    const buyers = users.filter(
      (user) => String(user.role || "").toLowerCase() === "buyer"
    );

    const sellers = users.filter(
      (user) => String(user.role || "").toLowerCase() === "seller"
    );

    const blocked = users.filter(isBlocked);

    return {
      total: users.length,
      buyers: buyers.length,
      sellers: sellers.length,
      blocked: blocked.length,
    };
  }, [users]);

  // FILTER USERS

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return users.filter((user) => {
      const role = String(user.role || "").toLowerCase();

      let matchesTab = true;

      if (activeTab === "buyer" || activeTab === "seller") {
        matchesTab = role === activeTab;
      } else if (activeTab === "blocked") {
        matchesTab = isBlocked(user);
      }

      const searchableText = [
        getUserName(user),
        user.email,
        user.phone,
        getUserID(user),
        user.role,
        user.location,
      ]
        .join(" ")
        .toLowerCase();

      return matchesTab && searchableText.includes(term);
    });
  }, [users, activeTab, search]);

  // BLOCK / UNBLOCK USER

  const toggleUserStatus = async (user) => {
    const id = getUserID(user);

    if (id == null) {
      setError("This user does not have a valid ID.");
      return;
    }

    if (isAdmin(user)) {
      setError("Administrator accounts cannot be blocked here.");
      return;
    }

    const newStatus = isBlocked(user) ? "active" : "blocked";
    const actionText = newStatus === "blocked" ? "block" : "unblock";

    if (
      !window.confirm(
        `Are you sure you want to ${actionText} ${getUserName(user)}?`
      )
    ) {
      return;
    }

    setActionLoading(id);
    setError("");
    setMessage("");

    try {
      // Your Go backend uses POST /api/admin/action
      const res = await fetch(`${API_URL}/admin/action`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: newStatus === "blocked" ? "suspend_user" : "activate_user",
          id: Number(id),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.success === false) {
        throw new Error(
          data.error ||
          data.message ||
          `Unable to update account. Server error: ${res.status}`
        );
      }

      // Go backend stores blocked accounts as "suspended".
      const updatedStatus =
        newStatus === "blocked" ? "suspended" : "active";

      setUsers((prev) =>
        prev.map((item) =>
          String(getUserID(item)) === String(id)
            ? { ...item, account_status: updatedStatus }
            : item
        )
      );

      setSelectedUser((prev) =>
        prev && String(getUserID(prev)) === String(id)
          ? { ...prev, account_status: updatedStatus }
          : prev
      );

      setMessage(
        `${getUserName(user)} has been ${
          newStatus === "blocked" ? "blocked" : "unblocked"
        } successfully.`
      );

    } catch (err) {
      console.error("Update user error:", err);
      setError(err.message || "Failed to update user.");
    } finally {
      setActionLoading(null);
    }
  };

  // PAGE

  return (
    <div className="admin-users-page">

      {/* HEADER */}

      <div className="admin-users-header">
        <div>
          <p className="admin-users-eyebrow">
            KLOSET ADMINISTRATION
          </p>

          <h1>User Management</h1>

          <p className="admin-users-description">
            Manage buyers, sellers, and marketplace accounts.
          </p>
        </div>

        <div className="admin-users-header-badge">
          <span className="admin-users-online-dot"></span>
          Administrator
        </div>
      </div>

      {/* STATISTICS */}

      <div className="admin-users-stats">

        <div className="admin-users-stat-card">
          <div className="admin-users-stat-icon">👥</div>
          <div>
            <p>Total Users</p>
            <h2>{stats.total}</h2>
          </div>
        </div>

        <div className="admin-users-stat-card">
          <div className="admin-users-stat-icon buyer-icon">🛍️</div>
          <div>
            <p>Buyers</p>
            <h2>{stats.buyers}</h2>
          </div>
        </div>

        <div className="admin-users-stat-card">
          <div className="admin-users-stat-icon seller-icon">🏷️</div>
          <div>
            <p>Sellers</p>
            <h2>{stats.sellers}</h2>
          </div>
        </div>

        <div className="admin-users-stat-card">
          <div className="admin-users-stat-icon">🚫</div>
          <div>
            <p>Blocked Accounts</p>
            <h2>{stats.blocked}</h2>
          </div>
        </div>

      </div>

      {/* USER MANAGEMENT */}

      <div className="admin-users-content">

        <div className="admin-users-toolbar">
          <div>
            <h2>Marketplace Users</h2>
            <p>View and manage registered accounts</p>
          </div>

          <div className="admin-users-toolbar-actions">

            <div className="admin-users-search">
              <span>⌕</span>

              <input
                type="text"
                placeholder="Search name, email or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            <button
              className="admin-users-refresh"
              onClick={fetchUsers}
              disabled={loading}
            >
              {loading ? "Loading..." : "↻ Refresh"}
            </button>

          </div>
        </div>

        {/* FEEDBACK */}

        {message && (
          <div className="admin-users-message">
            {message}
          </div>
        )}

        {error && (
          <div className="admin-users-message admin-users-error">
            {error}
          </div>
        )}

        {/* FILTER TABS */}

        <div className="admin-users-tabs">

          <button
            className={activeTab === "all" ? "active" : ""}
            onClick={() => setActiveTab("all")}
          >
            All Users <span>{stats.total}</span>
          </button>

          <button
            className={activeTab === "buyer" ? "active" : ""}
            onClick={() => setActiveTab("buyer")}
          >
            Buyers <span>{stats.buyers}</span>
          </button>

          <button
            className={activeTab === "seller" ? "active" : ""}
            onClick={() => setActiveTab("seller")}
          >
            Sellers <span>{stats.sellers}</span>
          </button>

          <button
            className={activeTab === "blocked" ? "active" : ""}
            onClick={() => setActiveTab("blocked")}
          >
            Blocked <span>{stats.blocked}</span>
          </button>

        </div>

        {/* TABLE */}

        {loading ? (
          <div className="admin-users-state">
            Loading marketplace users...
          </div>
        ) : error && users.length === 0 ? (
          <div className="admin-users-state">
            Unable to load users. Please check your backend.
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="admin-users-state">
            {search
              ? "No users match your search."
              : "No users found in this category."}
          </div>
        ) : (

          <div className="admin-users-table-wrapper">

            <table className="admin-users-table">

              <thead>
                <tr>
                  <th>User</th>
                  <th>User ID</th>
                  <th>Role</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredUsers.map((user) => {
                  const id = getUserID(user);
                  const blocked = isBlocked(user);
                  const administrator = isAdmin(user);
                  const busy = actionLoading === id;

                  return (
                    <tr key={id ?? user.email}>

                      <td>
                        <div className="admin-user-identity">

                          <div className="admin-user-avatar">
                            {getUserName(user).charAt(0).toUpperCase()}
                          </div>

                          <div>
                            <strong>{getUserName(user)}</strong>
                            <small>KLOSET member</small>
                          </div>

                        </div>
                      </td>

                      <td>#{id ?? "N/A"}</td>

                      <td>
                        <span
                          className={`admin-user-role ${
                            String(user.role || "").toLowerCase()
                          }`}
                        >
                          {user.role || "Unknown"}
                        </span>
                      </td>

                      <td>{user.email || "Not available"}</td>

                      <td>
                        <span
                          className={`admin-user-status ${
                            blocked ? "blocked" : "active"
                          }`}
                        >
                          {blocked ? "Blocked" : "Active"}
                        </span>
                      </td>

                      <td>
                        <div className="admin-user-actions">

                          <button
                            className="admin-user-view-button"
                            onClick={() => setSelectedUser(user)}
                          >
                            View
                          </button>

                          {!administrator && (
                            <button
                              className={`admin-user-action-button ${
                                blocked ? "unblock" : "block"
                              }`}
                              disabled={busy}
                              onClick={() => toggleUserStatus(user)}
                            >
                              {busy
                                ? "Please wait..."
                                : blocked
                                ? "Unblock"
                                : "Block"}
                            </button>
                          )}

                          {administrator && (
                            <span>Protected account</span>
                          )}

                        </div>
                      </td>

                    </tr>
                  );
                })}

              </tbody>

            </table>

          </div>
        )}

        <div className="admin-users-table-footer">
          Showing {filteredUsers.length} of {users.length} users
        </div>

      </div>

      {/* USER DETAILS MODAL */}

      {selectedUser && (

        <div
          className="admin-user-modal-overlay"
          onClick={() => setSelectedUser(null)}
        >

          <div
            className="admin-user-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <button
              className="admin-user-modal-close"
              onClick={() => setSelectedUser(null)}
            >
              ×
            </button>

            <div className="admin-user-modal-avatar">
              {getUserName(selectedUser).charAt(0).toUpperCase()}
            </div>

            <h2>{getUserName(selectedUser)}</h2>

            <p className="admin-user-modal-subtitle">
              KLOSET Account Details
            </p>

            <div className="admin-user-detail-row">
              <span>User ID</span>
              <strong>#{getUserID(selectedUser) ?? "N/A"}</strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Email</span>
              <strong>{selectedUser.email || "Not available"}</strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Role</span>
              <strong>{selectedUser.role || "Not available"}</strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Account Status</span>
              <strong>
                {isBlocked(selectedUser) ? "Blocked" : "Active"}
              </strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Joined</span>
              <strong>{formatDate(selectedUser.created_at)}</strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Phone</span>
              <strong>{selectedUser.phone || "Not available"}</strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Location</span>
              <strong>{selectedUser.location || "Not available"}</strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Subscription</span>
              <strong>
                {selectedUser.subscription_status || "Not available"}
              </strong>
            </div>

            <div className="admin-user-detail-row">
              <span>Listings</span>
              <strong>{selectedUser.listings ?? 0}</strong>
            </div>

            <button
              className="admin-user-modal-done"
              onClick={() => setSelectedUser(null)}
            >
              Close Details
            </button>

          </div>

        </div>

      )}

    </div>
  );
}

export default AdminUsers;
