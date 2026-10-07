import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Navbar from "./components/Navbar";

import Home from "./pages/Home";
import Marketplace from "./pages/Marketplace";
import ProductDetails from "./pages/ProductDetails";

import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";

import LoginPage from "./pages/LoginPage";
import Register from "./pages/Register";

import SellerLanding from "./pages/SellerLanding";
import SellerDashboard from "./pages/SellerDashboard";
import ClosetPlus from "./pages/ClosetPlus";
import MyProducts from "./pages/MyProducts";
import AddProduct from "./pages/AddProduct";
import EditProduct from "./pages/EditProduct";

import MyOrders from "./pages/MyOrders";
import Favorites from "./pages/Favorites";

import Chat from "./pages/Chat";

import EsewaPayment from "./pages/EsewaPayment";
import PaymentResult from "./pages/PaymentResult";


// =====================================================
// GET CURRENT USER
// =====================================================

function getUser() {
  try {
    const storedUser = localStorage.getItem("user");

    if (!storedUser) {
      return null;
    }

    return JSON.parse(storedUser);
  } catch (error) {
    console.error("Invalid user data:", error);
    localStorage.removeItem("user");
    return null;
  }
}


// =====================================================
// HOME ROUTE
// =====================================================
// New / logged-out users see Home.
// Logged-in users are redirected to their dashboard.

function HomeRoute() {
  const user = getUser();

  // New / logged-out user
  if (!user) {
    return <Home />;
  }

  // Buyer
  if (user.role === "buyer") {
    return <Navigate to="/marketplace" replace />;
  }

  // Seller
  if (user.role === "seller") {
    return <Navigate to="/seller-dashboard" replace />;
  }

  // Admin
  if (user.role === "admin") {
    return <Navigate to="/admin-dashboard" replace />;
  }

  // Fallback
  return <Navigate to="/marketplace" replace />;
}


// =====================================================
// APP
// =====================================================

function App() {
  return (
    <BrowserRouter>

      <Navbar />

      <Routes>

        {/* =================================================
            MAIN
        ================================================= */}

        <Route
          path="/"
          element={<HomeRoute />}
        />

        <Route
          path="/marketplace"
          element={<Marketplace />}
        />

        <Route
          path="/product/:id"
          element={<ProductDetails />}
        />


        {/* =================================================
            SELLER
        ================================================= */}

        <Route
          path="/seller-dashboard"
          element={<SellerDashboard />}
        />

        <Route
          path="/add-product"
          element={<AddProduct />}
        />

        <Route
          path="/my-products"
          element={<MyProducts />}
        />

        <Route
          path="/edit-product/:id"
          element={<EditProduct />}
        />

        <Route
          path="/closet-plus"
          element={<ClosetPlus />}
        />

        <Route
          path="/sell"
          element={<SellerLanding />}
        />


        {/* =================================================
            CART & CHECKOUT
        ================================================= */}

        <Route
          path="/cart"
          element={<Cart />}
        />

        <Route
          path="/checkout"
          element={<Checkout />}
        />

        <Route
          path="/checkout/:productId"
          element={<Checkout />}
        />


        {/* =================================================
            ESEWA PAYMENT
        ================================================= */}

        <Route
          path="/payment/esewa"
          element={<EsewaPayment />}
        />

        <Route
          path="/payment/result"
          element={<PaymentResult />}
        />


        {/* =================================================
            ORDERS
        ================================================= */}

        <Route
          path="/my-orders"
          element={<MyOrders />}
        />


        {/* =================================================
            FAVORITES
        ================================================= */}

        <Route
          path="/favorites"
          element={<Favorites />}
        />


        {/* =================================================
            CHAT
        ================================================= */}

        <Route
          path="/chat"
          element={<Chat />}
        />


        {/* =================================================
            AUTHENTICATION
        ================================================= */}

        <Route
          path="/login"
          element={<LoginPage />}
        />

        <Route
          path="/register"
          element={<Register />}
        />

      </Routes>

    </BrowserRouter>
  );
}

export default App;