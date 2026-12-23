// Central place for secrets and auth settings.
// In production the server refuses to run with missing or default secrets,
// because a known JWT secret lets anyone forge user and admin tokens.
import crypto from 'crypto';

const isProd = process.env.NODE_ENV === 'production';
const DEV_JWT_SECRET = 'default_jwt_secret_for_development';

export const getJwtSecret = () => {
  const s = process.env.JWT_SECRET;
  if (s && s !== DEV_JWT_SECRET) return s;
  if (isProd) throw new Error('JWT_SECRET is missing or uses the development default. Set a long random JWT_SECRET in backend/.env');
  return DEV_JWT_SECRET;
};

// Returns null when admin login must be disabled (production without credentials).
export const getAdminCreds = () => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) return { email, password };
  if (isProd) return null;
  return { email: email || 'admin@inkdapper.com', password: password || 'admin123' };
};

// Fail fast at startup instead of silently running with forgeable tokens.
export const assertSecurityConfig = () => {
  getJwtSecret();
  if (isProd && !getAdminCreds()) console.error('[security] ADMIN_EMAIL / ADMIN_PASSWORD not set — admin login is disabled.');
  if (isProd && !process.env.RAZORPAY_WEBHOOK_SECRET) console.warn('[security] RAZORPAY_WEBHOOK_SECRET not set — Razorpay webhook is disabled (orders still confirm through the checkout callback).');
};

export const USER_TOKEN_TTL = process.env.USER_TOKEN_TTL || '30d';
export const ADMIN_TOKEN_TTL = process.env.ADMIN_TOKEN_TTL || '7d';

// Constant-time string comparison (avoids timing leaks on secrets / codes).
export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
};

export const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
