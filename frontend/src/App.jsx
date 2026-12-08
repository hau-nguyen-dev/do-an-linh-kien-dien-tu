import React, { useState, useEffect, useMemo, useRef } from 'react';

// Data & Utils & Services
import { parseRoute } from './utils/router.js';
import { getStorage, setStorage } from './utils/storage.js';
import { buildCartItem, mergeCartItems, repriceCart } from './utils/cart.js';
import { API_CONFIG } from './services/api.js';
import { productService } from './services/productService.js';
import { reviewService } from './services/reviewService.js';
import { orderService } from './services/orderService.js';
import { API_BASE_URL } from './services/api.js';
import { authService } from './services/authService.js';
import { INITIAL_PRODUCTS } from './data/products.js';
import { ARTICLES, FAQS } from './data/articles.js';

// Components
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import QuickViewModal from './components/QuickViewModal.jsx';
import VoucherModal from './components/VoucherModal.jsx';
import AuthModal from './components/AuthModal.jsx';
import LoginPrompt from './components/LoginPrompt.jsx';
import Toast from './components/Toast.jsx';

// Pages
import HomePage from './pages/HomePage.jsx';
import ProductDetailPage from './pages/ProductDetailPage.jsx';
import CategoryPage from './pages/CategoryPage.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import OrderSuccessPage from './pages/OrderSuccessPage.jsx';
import OrdersHistoryPage from './pages/OrdersHistoryPage.jsx';

// Các trang cần tài khoản: chưa đăng nhập thì hiện lời nhắc này thay cho nội dung trang
const LOGIN_PROMPTS = {
  checkout: "Bạn cần tài khoản để đặt hàng và theo dõi đơn. Giỏ hàng của bạn vẫn được giữ nguyên.",
  orders: "Đăng nhập để xem và theo dõi đơn hàng của bạn.",
  account: "Đăng nhập để sửa thông tin và sổ địa chỉ.",
};

export function App() {
  // 1. ROUTER STATE
  const [currentRoute, setCurrentRoute] = useState(() =>
    parseRoute(window.location.hash)
  );

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentRoute(parseRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const navigate = (hash) => {
    window.location.hash = hash;
  };

  // 2. BACKEND & PERSISTENT GLOBAL STATE
  const [products, setProducts] = useState(() => INITIAL_PRODUCTS);
  const [banners, setBanners] = useState([]);
  const [articles, setArticles] = useState(() => ARTICLES);
  const [faqs, setFaqs] = useState(() => FAQS);
  const [storeSettings, setStoreSettings] = useState({});
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [savedCart, setCart] = useState(() => getStorage("net_cart", []));
  const cart = useMemo(() => repriceCart(savedCart, products), [savedCart, products]);
  const [wishlist, setWishlist] = useState(() => getStorage("net_wishlist", []));
  const [orders, setOrders] = useState([]);
  const [currentUser, setCurrentUser] = useState(() => (authService.hasSession() ? getStorage("net_user", null) : null));
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [selectedVoucherCode, setSelectedVoucherCode] = useState("");
  const [productReviews, setProductReviews] = useState(() => getStorage("net_custom_reviews", {}));

  // Nạp dữ liệu thực tế từ SQLite Backend (nếu server đang chạy)
  useEffect(() => {
    productService.getAll()
      .then((data) => {
        if (data && data.length > 0) setProducts(data);
      })
      .catch((err) => {
        console.warn('[App] Backend offline, hiển thị catalog sản phẩm cục bộ:', err);
      });

    fetch(`${API_BASE_URL}/banners`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setBanners(data); })
      .catch((err) => console.error('[App] Lỗi tải banners:', err));

    fetch(`${API_BASE_URL}/articles`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setArticles(data); })
      .catch((err) => console.error('[App] Lỗi tải articles:', err));

    fetch(`${API_BASE_URL}/faqs`)
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setFaqs(data); })
      .catch((err) => console.error('[App] Lỗi tải faqs:', err));

    fetch(`${API_BASE_URL}/settings`)
      .then((res) => res.json())
      .then((data) => { if (data) setStoreSettings(data); })
      .catch((err) => console.error('[App] Lỗi tải settings:', err));
  }, []);

  // Tự động đồng bộ sản phẩm mới nhất từ SQLite (Realtime Polling 3s & Window Focus)
  useEffect(() => {
    const refreshData = () => {
      productService.getAll()
        .then((data) => {
          if (data && data.length > 0) {
            setProducts(data);
            // Xóa cache review cục bộ cũ để đồng bộ tuyệt đối với SQLite (tránh sót đánh giá đã xóa)
            setProductReviews((prev) => (Object.keys(prev).length > 0 ? {} : prev));
            if (Object.keys(getStorage("net_custom_reviews", {})).length > 0) {
              setStorage("net_custom_reviews", {});
            }
          }
        })
        .catch((err) => console.warn('[App] Auto-refresh products error:', err));

      // Chỉ tải đơn của chính khách đang đăng nhập (server không trả toàn bộ đơn cho khách)
      if (currentUser?.phone) {
        orderService.getOrders(currentUser.phone)
          .then((data) => {
            if (Array.isArray(data)) setOrders(data);
          })
          .catch((err) => console.warn('[App] Auto-refresh orders error:', err));
      } else {
        setOrders([]);
      }
    };

    refreshData();
    const timer = setInterval(refreshData, 3000);
    window.addEventListener('focus', refreshData);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refreshData);
    };
  }, [currentUser?.phone]);

  // Trả về đơn do server tạo (mã đơn do server cấp). Lỗi được ném lên để trang thanh toán hiển thị.
  // Server tự tính giá; total chỉ để server đối chiếu với số tiền khách đang thấy.
  const handleAddOrder = async ({ delivery, note, paymentMethod, shippingMethod, items, voucherCode, total }) => {
    const created = await orderService.createOrder({
      customerName: delivery.recipientName,
      phone: delivery.phone,
      address: delivery.address,
      ward: delivery.ward,
      city: delivery.city,
      note,
      paymentMethod,
      shippingMethod,
      items: items.map(({ id, name, variantId, selectedColor, selectedStorage, quantity }) => (
        { id, name, variantId, selectedColor, selectedStorage, quantity }
      )),
      voucherCode,
      total,
    });
    setOrders((prev) => [created, ...prev]);
    return created;
  };

  const handleCancelOrder = async (orderId, reason) => {
    try {
      const cancelled = await orderService.cancelOrder(orderId, reason);
      setOrders((prev) => prev.map((o) => (o.orderId === orderId ? cancelled : o)));
      showToast(`Đã hủy thành công đơn hàng #${orderId}`, "info");
    } catch (err) {
      showToast(err.message || "Không thể hủy đơn hàng. Vui lòng thử lại!", "info");
    }
  };

  const handleReorder = (items) => {
    setCart((prev) => mergeCartItems(prev, items));
    setIsCartOpen(true);
    showToast("Đã thêm các sản phẩm vào giỏ hàng!", "success");
  };

  const handleAddReview = async (productId, newReview) => {
    try {
      await reviewService.addReview(productId, newReview);
      const updated = await productService.getById(productId);
      if (updated) {
        setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      }
      showToast("Cảm ơn bạn! Đánh giá đã được xuất bản trên nét.", "success");
    } catch (err) {
      console.warn('[App] Lưu review lên SQLite thất bại, chuyển lưu cục bộ:', err);
      setProductReviews((prev) => {
        const updated = { ...prev, [productId]: [newReview, ...(prev[productId] || [])] };
        setStorage("net_custom_reviews", updated);
        return updated;
      });
      showToast("Cảm ơn bạn! Đánh giá đã được lưu tạm cục bộ.", "info");
    }
  };

  useEffect(() => setStorage("net_cart", savedCart), [savedCart]);
  useEffect(() => setStorage("net_wishlist", wishlist), [wishlist]);
  useEffect(() => setStorage("net_orders", orders), [orders]);
  useEffect(() => setStorage("net_user", currentUser), [currentUser]);

  // Token hết hạn hoặc bị server từ chối: đăng xuất để khách đăng nhập lại
  useEffect(() => {
    const handleSessionExpired = () => {
      setCurrentUser(null);
      showToast("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.", "info");
    };
    window.addEventListener('net-auth-expired', handleSessionExpired);
    return () => window.removeEventListener('net-auth-expired', handleSessionExpired);
  }, []);

  // 3. UI STATE
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [faqOpen, setFaqOpen] = useState({});

  const searchInputRef = useRef(null);

  // Toast System
  const showToast = (message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  // 4. CART INTERACTIONS
  const addToCart = (product, options = {}) => {
    const item = buildCartItem(product, options);
    setCart((prev) => mergeCartItems(prev, [item]));
    showToast(`Đã thêm "${product.name}" vào giỏ hàng!`);
  };

  const updateCartQuantity = (cartItemId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (cartItemId) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
    showToast("Đã xóa sản phẩm khỏi giỏ hàng", "info");
  };

  const clearCart = () => {
    setCart([]);
    showToast("Đã dọn sạch giỏ hàng", "info");
  };

  const totalCartCount = useMemo(
    () => cart.reduce((total, item) => total + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((total, item) => total + item.price * item.quantity, 0),
    [cart]
  );

  // 5. WISHLIST TOGGLE
  const toggleWishlist = (productId, productName) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      if (exists) {
        showToast(`Đã bỏ "${productName}" khỏi yêu thích`, "info");
        return prev.filter((id) => id !== productId);
      } else {
        showToast(`Đã lưu "${productName}" vào yêu thích!`);
        return [...prev, productId];
      }
    });
  };

  // 6. SEARCH & HOTKEY
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setQuickViewProduct(null);
        setIsCartOpen(false);
        setIsMobileMenuOpen(false);
        setIsAuthOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Lọc sản phẩm hiển thị trên Client: Chỉ hiển thị các sản phẩm có trạng thái Đang bán (active), ẩn hoàn toàn các sản phẩm Tạm ẩn (inactive)
  const activeProducts = useMemo(() => {
    return products.filter((p) => (p.status || p.trangThai || "active") === "active");
  }, [products]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return activeProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.specsShort && p.specsShort.toLowerCase().includes(q))
    ).slice(0, 5);
  }, [activeProducts, searchQuery]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setIsSearchFocused(false);
      navigate(`#/category/all?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <div className="NTTrangChCNgNgh w-full min-h-screen bg-white text-[#141923] flex flex-col font-sans selection:bg-[#0275A9] selection:text-white">
      {/* HEADER */}
      <Header
        storeSettings={storeSettings}
        currentRoute={currentRoute}
        navigate={navigate}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        isSearchFocused={isSearchFocused}
        setIsSearchFocused={setIsSearchFocused}
        searchResults={searchResults}
        handleSearchSubmit={handleSearchSubmit}
        totalCartCount={totalCartCount}
        wishlist={wishlist}
        currentUser={currentUser}
        setIsCartOpen={setIsCartOpen}
        setIsAuthOpen={setIsAuthOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        searchInputRef={searchInputRef}
        showToast={showToast}
      />

      {/* DYNAMIC ROUTED CONTENT AREA */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto">
        {currentRoute.page === "home" && (
          <HomePage
            products={activeProducts}
            banners={banners}
            articles={articles}
            faqs={faqs}
            settings={storeSettings}
            isLoading={isLoadingProducts}
            onAddToCart={addToCart}
            onToggleWishlist={toggleWishlist}
            wishlist={wishlist}
            onQuickView={setQuickViewProduct}
            onNavigate={navigate}
            faqOpen={faqOpen}
            setFaqOpen={setFaqOpen}
            onShowToast={showToast}
          />
        )}

        {currentRoute.page === "pdp" && (() => {
          const pdpProduct = products.find(
            (p) => p.id === currentRoute.productId || p.slug === currentRoute.productId
          );
          const pdpKey = pdpProduct?.id || currentRoute.productId;
          return (
          <ProductDetailPage
            products={products}
            productId={currentRoute.productId}
            onAddToCart={addToCart}
            onToggleWishlist={toggleWishlist}
            wishlist={wishlist}
            onNavigate={navigate}
            onShowToast={showToast}
            customReviews={productReviews[pdpKey] || []}
            onAddReview={handleAddReview}
            storeSettings={storeSettings}
          />
          );
        })()}

        {currentRoute.page === "category" && (
          <CategoryPage
            products={activeProducts}
            categorySlug={currentRoute.categorySlug}
            onAddToCart={addToCart}
            onToggleWishlist={toggleWishlist}
            wishlist={wishlist}
            onQuickView={setQuickViewProduct}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {!currentUser && LOGIN_PROMPTS[currentRoute.page] && (
          <LoginPrompt message={LOGIN_PROMPTS[currentRoute.page]} onLogin={() => setIsAuthOpen(true)} />
        )}

        {currentUser && currentRoute.page === "account" && (
          <AccountPage
            key={currentUser.id}
            user={currentUser}
            onUserUpdated={setCurrentUser}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {currentUser && currentRoute.page === "checkout" && (
          <CheckoutPage
            cart={cart}
            cartSubtotal={cartSubtotal}
            onClearCart={clearCart}
            onNavigate={navigate}
            currentUser={currentUser}
            onAddOrder={handleAddOrder}
            onShowToast={showToast}
            selectedVoucherCode={selectedVoucherCode}
            onVoucherRemoved={() => setSelectedVoucherCode("")}
            onOpenVoucherModal={() => setIsVoucherModalOpen(true)}
          />
        )}

        {currentRoute.page === "order-success" && (
          <OrderSuccessPage
            orderId={currentRoute.orderId}
            orders={orders}
            onNavigate={navigate}
          />
        )}

        {currentUser && currentRoute.page === "orders" && (
          <OrdersHistoryPage
            orders={orders}
            onNavigate={navigate}
            onShowToast={showToast}
            onCancelOrder={handleCancelOrder}
            onReorder={handleReorder}
          />
        )}
      </main>

      {/* FOOTER */}
      <Footer navigate={navigate} showToast={showToast} storeSettings={storeSettings} />

      {/* CART DRAWER */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        totalCartCount={totalCartCount}
        cartSubtotal={cartSubtotal}
        updateQuantity={updateCartQuantity}
        removeFromCart={removeFromCart}
        clearCart={clearCart}
        onOpenVoucherModal={() => setIsVoucherModalOpen(true)}
        onCheckout={() => {
          setIsCartOpen(false);
          navigate("#/checkout");
        }}
        navigate={navigate}
      />

      {/* VOUCHER MODAL */}
      <VoucherModal
        isOpen={isVoucherModalOpen}
        onClose={() => setIsVoucherModalOpen(false)}
        onSelectVoucher={(code) => {
          setSelectedVoucherCode(code);
          // Trang thanh toán mới kiểm tra điều kiện và báo đã áp dụng
          if (currentRoute.page !== "checkout") showToast(`Đã chọn mã ${code}, áp dụng khi thanh toán.`, "success");
        }}
        cartSubtotal={cartSubtotal}
        currentCode={selectedVoucherCode}
      />

      {/* AUTH MODAL */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        currentUser={currentUser}
        onLogin={(userData) => {
          setCurrentUser(userData);
          setIsAuthOpen(false);
          showToast(`Chào mừng trở lại, ${userData.name}!`, "success");
        }}
        onLogout={() => {
          authService.logout();
          setCurrentUser(null);
          showToast("Đã đăng xuất tài khoản", "info");
        }}
        onNavigateOrders={() => {
          setIsAuthOpen(false);
          navigate("#/orders");
        }}
        onNavigateAccount={() => {
          setIsAuthOpen(false);
          navigate("#/account");
        }}
      />

      {/* QUICK VIEW MODAL */}
      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        onAddToCart={(p) => addToCart(p)}
        onViewDetail={(id) => navigate(`#/product/${id}`)}
      />

      {/* TOAST SYSTEM */}
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

export default App;
