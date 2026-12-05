/**
 * analytics.js — lightweight, privacy-safe analytics loader for Ink Dapper.
 *
 * Supports three providers, each enabled ONLY when its ID is present in the
 * build-time environment. With no IDs set, every function here is a no-op and
 * nothing is loaded — so this file is completely safe to ship as-is.
 *
 * To enable, add any of these to frontend/.env (see .env.example):
 *   VITE_GA4_ID        = G-XXXXXXXXXX      (Google Analytics 4)
 *   VITE_META_PIXEL_ID = 1234567890        (Meta / Facebook Pixel)
 *   VITE_CLARITY_ID    = abcdefghij        (Microsoft Clarity heatmaps)
 *
 * Usage:
 *   import { initAnalytics, trackPageView, trackEvent, trackPurchase } from './utils/analytics'
 *   initAnalytics()               // once, at app start
 *   trackPageView('/collection')  // on every route change
 *   trackEvent('add_to_cart', { value: 699, currency: 'INR' })
 *   trackPurchase({ id, value, currency, items })
 */

const GA4_ID = import.meta.env.VITE_GA4_ID;
const META_PIXEL_ID = import.meta.env.VITE_META_PIXEL_ID;
const CLARITY_ID = import.meta.env.VITE_CLARITY_ID;

let initialized = false;

const hasWindow = () => typeof window !== 'undefined';

// Inject a script tag once (guards against duplicates).
const injectScript = (src, id) => {
  if (!hasWindow() || document.getElementById(id)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  s.id = id;
  document.head.appendChild(s);
};

const initGA4 = () => {
  if (!GA4_ID || !hasWindow()) return;
  injectScript(`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`, 'ga4-src');
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  window.gtag('js', new Date());
  // We send page_view manually on route change, so disable the automatic one.
  window.gtag('config', GA4_ID, { send_page_view: false });
};

const initMetaPixel = () => {
  if (!META_PIXEL_ID || !hasWindow() || window.fbq) return;
  /* eslint-disable */
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0';
    n.queue = []; t = b.createElement(e); t.async = !0;
    t.src = v; s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable */
  window.fbq('init', META_PIXEL_ID);
  window.fbq('track', 'PageView');
};

const initClarity = () => {
  if (!CLARITY_ID || !hasWindow() || window.clarity) return;
  /* eslint-disable */
  (function (c, l, a, r, i, t, y) {
    c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
    t = l.createElement(r); t.async = 1;
    t.src = 'https://www.clarity.ms/tag/' + i;
    y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
  })(window, document, 'clarity', 'script', CLARITY_ID);
  /* eslint-enable */
};

/** Initialise every provider that has an ID configured. Safe to call once. */
export const initAnalytics = () => {
  if (initialized || !hasWindow()) return;
  initialized = true;
  try { initGA4(); } catch (e) { /* never break the app for analytics */ }
  try { initMetaPixel(); } catch (e) { /* noop */ }
  try { initClarity(); } catch (e) { /* noop */ }
};

/** Record a single-page-app page view across all active providers. */
export const trackPageView = (path) => {
  if (!hasWindow()) return;
  const page = path || window.location.pathname;
  try {
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'page_view', {
        page_path: page,
        page_location: window.location.href,
        page_title: document.title,
      });
    }
    if (META_PIXEL_ID && window.fbq) window.fbq('track', 'PageView');
  } catch (e) { /* noop */ }
};

/** Generic event helper. `name` uses GA4 naming; mapped to Pixel where sensible. */
export const trackEvent = (name, params = {}) => {
  if (!hasWindow()) return;
  try {
    if (GA4_ID && window.gtag) window.gtag('event', name, params);
    if (META_PIXEL_ID && window.fbq) {
      const pixelMap = {
        add_to_cart: 'AddToCart',
        begin_checkout: 'InitiateCheckout',
        add_to_wishlist: 'AddToWishlist',
        view_item: 'ViewContent',
        search: 'Search',
        sign_up: 'CompleteRegistration',
      };
      const pixelEvent = pixelMap[name];
      if (pixelEvent) {
        window.fbq('track', pixelEvent, {
          value: params.value,
          currency: params.currency || 'INR',
          content_ids: params.content_ids,
          content_name: params.content_name,
        });
      } else {
        window.fbq('trackCustom', name, params);
      }
    }
  } catch (e) { /* noop */ }
};

/** Purchase / conversion event — call after a successful order. */
export const trackPurchase = ({ id, value, currency = 'INR', items = [] } = {}) => {
  if (!hasWindow()) return;
  try {
    if (GA4_ID && window.gtag) {
      window.gtag('event', 'purchase', {
        transaction_id: id,
        value,
        currency,
        items,
      });
    }
    if (META_PIXEL_ID && window.fbq) {
      window.fbq('track', 'Purchase', {
        value,
        currency,
        content_ids: items.map((i) => i.item_id || i.id).filter(Boolean),
        num_items: items.length,
      });
    }
  } catch (e) { /* noop */ }
};
