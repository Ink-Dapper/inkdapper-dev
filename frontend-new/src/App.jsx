import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import SkeletonLoader from './components/SkeletonLoader';
import ScrollToTop from './components/ScrollToTop';
import NotFound from './pages/NotFound';
import { setupGlobalErrorHandling } from './utils/errorHandler';
import ErrorBoundary from './components/ErrorBoundary';
import PerformanceTracker from './components/PerformanceTracker';
import { trackPageView } from './utils/analytics';

// Lazy load modals
const NewsletterModal = lazy(() => import('./components/NewsletterModal'));
const PriceOfferModal = lazy(() => import('./components/PriceOfferModal'));
const Chatbot = lazy(() => import('./components/Chatbot'));

// Lazy load pages with dynamic imports and prefetching
const Collection = lazy(() => import(/* webpackChunkName: "collection" */ './pages/Collection'));
const Product = lazy(() => import(/* webpackChunkName: "product" */ './pages/Product'));
const Cart = lazy(() => import(/* webpackChunkName: "cart" */ './pages/Cart'));
const PlaceOrder = lazy(() => import(/* webpackChunkName: "place-order" */ './pages/PlaceOrder'));
const Orders = lazy(() => import(/* webpackChunkName: "orders" */ './pages/Orders'));
const About = lazy(() => import(/* webpackChunkName: "about" */ './pages/About'));
const Contact = lazy(() => import(/* webpackChunkName: "contact" */ './pages/Contact'));
const Home = lazy(() => import(/* webpackChunkName: "home" */ './redesign/RedesignHome'));
const Login = lazy(() => import(/* webpackChunkName: "login" */ './pages/Login'));
const Profile = lazy(() => import(/* webpackChunkName: "profile" */ './pages/Profile'));
const OrderDetails = lazy(() => import(/* webpackChunkName: "order-details" */ './pages/OrderDetails'));
const Wishlist = lazy(() => import(/* webpackChunkName: "wishlist" */ './pages/Wishlist'));
const ReviewViewMore = lazy(() => import(/* webpackChunkName: "reviews" */ './components/ListReviews'));
const PrivacyPolicy = lazy(() => import(/* webpackChunkName: "privacy" */ './pages/PrivacyPolicy'));
const Custom = lazy(() => import(/* webpackChunkName: "custom" */ './pages/Custom'));
const TermsAndConditions = lazy(() => import(/* webpackChunkName: "terms" */ './pages/TermsAndConditions'));
const CancellationAndRefund = lazy(() => import(/* webpackChunkName: "cancellation" */ './pages/CancellationAndRefund'));
const ShippingAndDelivery = lazy(() => import(/* webpackChunkName: "shipping" */ './pages/ShippingAndDelivery'));
const ChatbotPage = lazy(() => import(/* webpackChunkName: "chatbot" */ './pages/ChatbotPage'));
const JobExplore = lazy(() => import(/* webpackChunkName: "job-explore" */ './pages/JobExplore'));
const AIDesigner = lazy(() => import(/* webpackChunkName: "ai-designer" */ './pages/AIDesigner'));
const BulkOrder = lazy(() => import(/* webpackChunkName: "bulk-order" */ './pages/BulkOrder'));
const Blog = lazy(() => import(/* webpackChunkName: "blog" */ './pages/Blog'));
const BlogPost = lazy(() => import(/* webpackChunkName: "blog-post" */ './pages/BlogPost'));

const App = () => {
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';
  // Home is the first page re-skinned to the new UI; it renders its own dark
  // shell (nav/dock/footer), so the legacy chrome is hidden on '/'.
  const isHome = location.pathname === '/';

  // Scroll to top on every route change (fixes mobile scroll position)
  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    // Record a page view for the new route (no-op unless analytics IDs are set).
    trackPageView(location.pathname);
  }, [location.pathname]);

  // Initialize global error handling
  useEffect(() => {
    setupGlobalErrorHandling();
  }, []);

  // Prefetch the most-visited routes during browser idle time so they are
  // already in the module cache when the user navigates to them.
  useEffect(() => {
    const prefetch = () => {
      // Each import() call resolves from the chunk Vite/Rollup already split.
      // We intentionally ignore the returned promise — this is fire-and-forget.
      import('./pages/Collection');
      import('./pages/Product');
      import('./pages/Cart');
    };
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(prefetch, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(prefetch, 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="app-container">
      {/* Global Background (legacy light theme) — hidden on the dark re-skinned home */}
      {!isHome && (
      <div className="global-background">
        <div className="absolute inset-0 bg-gradient-to-br from-orange-50/30 via-red-50/10 to-yellow-50/10"></div>
        <div className="absolute top-0 left-1/4 w-72 h-72 bg-gradient-to-r from-orange-200/15 to-red-200/15 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse"></div>
        <div className="absolute bottom-0 right-1/4 w-72 h-72 bg-gradient-to-r from-yellow-200/15 to-orange-200/15 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse animation-delay-2000"></div>
        <div className="absolute top-1/2 left-0 w-48 h-48 bg-gradient-to-r from-red-200/15 to-pink-200/15 rounded-full mix-blend-multiply filter blur-xl opacity-15 animate-pulse animation-delay-1000"></div>
        <div className="absolute top-1/4 right-0 w-64 h-64 bg-gradient-to-r from-yellow-200/10 to-orange-200/10 rounded-full mix-blend-multiply filter blur-xl opacity-12 animate-pulse animation-delay-3000"></div>
        <div className="absolute bottom-1/4 left-1/2 w-56 h-56 bg-gradient-to-r from-red-200/12 to-orange-200/12 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-pulse animation-delay-1500"></div>
      </div>
      )}

      {/* Main Content */}
      <div className={isHome ? 'relative z-10' : `relative z-10 px-0 md:pb-0 ${isLoginPage ? 'pt-0 pb-0' : 'pt-[4.5rem] md:pt-0 pb-[6rem] md:pb-0'}`}>
        <ToastContainer />
        <PerformanceTracker />
        {!isHome && <Navbar />}
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<SkeletonLoader />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/collection" element={<Collection />} />
              <Route path="/custom" element={<Custom />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/product/:slug" element={<Product />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/login" element={<Login />} />
              <Route path="/place-order" element={<PlaceOrder />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/order-details/:productId" element={<OrderDetails />} />
              <Route path="/review-page" element={<ReviewViewMore />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
              <Route path="/cancellation-and-refund" element={<CancellationAndRefund />} />
              <Route path="/shipping-and-delivery" element={<ShippingAndDelivery />} />
              <Route path="/chatbot" element={<ChatbotPage />} />
              <Route path="/jobs" element={<JobExplore />} />
              <Route path="/ai-designer" element={<AIDesigner />} />
              <Route path="/bulk" element={<BulkOrder />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="/blog/:slug" element={<BlogPost />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          {!isLoginPage && !isHome && <Footer />}
          <ScrollToTop />
          {!isHome && (
            <Suspense fallback={null}>
              <Chatbot />
              <NewsletterModal />
              <PriceOfferModal />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>
    </div>
  );
};

export default App;
