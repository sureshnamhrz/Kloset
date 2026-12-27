import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";

import { API_URL } from "../services/config";

import "./Navbar.css";


function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const profileRef = useRef(null);


  // =====================================================
  // GET CURRENT USER
  // =====================================================

  const getUser = () => {
    try {
      const storedUser = localStorage.getItem("user");

      if (!storedUser) {
        return null;
      }

      return JSON.parse(storedUser);
    } catch (error) {
      return null;
    }
  };

  const user = getUser();


  // =====================================================
  // CLOSE DROPDOWN WHEN CLICKING OUTSIDE
  // =====================================================

  useEffect(() => {

    const handleOutsideClick = (event) => {

      // If the click is outside the profile menu
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }

    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
    };

  }, []);


  // =====================================================
  // LOGO DESTINATION
  // =====================================================

  const getLogoDestination = () => {

    if (!user) {
      return "/";
    }

    if (user.role === "buyer") {
      return "/marketplace";
    }

    if (user.role === "seller") {
      return "/seller-dashboard";
    }

    if (user.role === "admin") {
      return "/admin-dashboard";
    }

    return "/";
  };


  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = () => {

    localStorage.removeItem("user");

    setMenuOpen(false);

    fetch(`${API_URL}/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});

    navigate("/");
  };


  // =====================================================
  // CLOSE MENU
  // =====================================================

  const closeMenu = () => {
    setMenuOpen(false);
  };


  return (
    <nav className="navbar">

      {/* =================================================
          LOGO
      ================================================= */}

      <Link
        to={getLogoDestination()}
        className="navbar-logo"
        onClick={closeMenu}
      >
        KLOSET
      </Link>


      {/* =================================================
          MAIN NAVIGATION
      ================================================= */}

      <div className="navbar-links">

        {/* LOGGED OUT */}

        {!user && (
          <>
            <Link
              to="/"
              onClick={closeMenu}
            >
              Home
            </Link>

            <Link
              to="/marketplace"
              onClick={closeMenu}
            >
              Marketplace
            </Link>
          </>
        )}


        {/* BUYER */}

        {user?.role === "buyer" && (
          <>
            <Link
              to="/marketplace"
              onClick={closeMenu}
            >
              Marketplace
            </Link>

            <Link
              to="/favorites"
              onClick={closeMenu}
            >
              ♡ Likes
            </Link>

            <Link
              to="/my-orders"
              onClick={closeMenu}
            >
              Orders
            </Link>
          </>
        )}


        {/* SELLER */}

        {user?.role === "seller" && (
          <>
            <Link
              to="/marketplace"
              onClick={closeMenu}
            >
              Marketplace
            </Link>

            <Link
              to="/seller-dashboard"
              onClick={closeMenu}
            >
              Dashboard
            </Link>

            <Link
              to="/my-products"
              onClick={closeMenu}
            >
              My Products
            </Link>

            <Link to="/seller-orders" onClick={closeMenu}>
              Sales
            </Link>
          </>
        )}


        {/* ADMIN */}

        {user?.role === "admin" && (
          <>
            <Link
              to="/marketplace"
              onClick={closeMenu}
            >
              Marketplace
            </Link>

            <Link
              to="/admin-dashboard"
              onClick={closeMenu}
            >
              Admin Dashboard
            </Link>
          </>
        )}

      </div>


      {/* =================================================
          PROFILE MENU
      ================================================= */}

      <div
        className="profile-menu"
        ref={profileRef}
      >

        <button
          className="profile-button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Account menu"
        >
          👤
        </button>


        {/* =================================================
            DROPDOWN
        ================================================= */}

        {menuOpen && (
          <div className="profile-dropdown">

            {/* LOGGED OUT */}

            {!user && (
              <>
                <Link
                  to="/login"
                  onClick={closeMenu}
                >
                  Login
                </Link>

                <Link
                  to="/register"
                  onClick={closeMenu}
                >
                  Register
                </Link>
              </>
            )}


            {/* LOGGED IN */}

            {user && (
              <>

                <div className="profile-name">
                  Hi, {user.name}
                </div>


                {/* BUYER */}

                {user.role === "buyer" && (
                  <>
                    <Link
                      to="/favorites"
                      onClick={closeMenu}
                    >
                      ♡ Likes
                    </Link>

                    <Link
                      to="/cart"
                      onClick={closeMenu}
                    >
                      🛒 Cart
                    </Link>

                    <Link
                      to="/my-orders"
                      onClick={closeMenu}
                    >
                      🧾 My Orders
                    </Link>

                    <Link
                      to="/chat"
                      onClick={closeMenu}
                    >
                      💬 Messages
                    </Link>
                  </>
                )}


                {/* SELLER */}

                {user.role === "seller" && (
                  <>
                    <Link
                      to="/seller-dashboard"
                      onClick={closeMenu}
                    >
                      📊 Seller Dashboard
                    </Link>

                    <Link to="/seller-orders" onClick={closeMenu}>
                      📦 My Sales
                    </Link>

                    <Link
                      to="/my-products"
                      onClick={closeMenu}
                    >
                      👗 My Products
                    </Link>

                    <Link
                      to="/closet-plus"
                      onClick={closeMenu}
                    >
                      ✨ KLOSET Plus
                    </Link>

                    <Link
                      to="/chat"
                      onClick={closeMenu}
                    >
                      💬 Messages
                    </Link>
                  </>
                )}


                {/* ADMIN */}

                {user.role === "admin" && (
                  <Link to="/admin-dashboard" onClick={closeMenu}>
                    🛠️ Admin Dashboard
                  </Link>
                )}

                <Link to="/account" onClick={closeMenu}>
                  ⚙️ My Profile
                </Link>


                {/* LOGOUT */}

                <button
                  className="logout-button"
                  onClick={handleLogout}
                >
                  Logout
                </button>

              </>
            )}

          </div>
        )}

      </div>

    </nav>
  );
}

export default Navbar;