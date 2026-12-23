// Small in-memory rate limiter (fixed window). No extra dependency needed.
// The API runs as a single PM2 process, so one in-process store is enough.
// Limits are generous on purpose: many Indian mobile users share one IP (CGNAT).

const stores = new Set();

export const rateLimit = ({ name, windowMs, max, message, key }) => {
  const hits = new Map();
  stores.add(hits);
  const msg = message || 'Too many requests. Please wait a moment and try again.';
  return (req, res, next) => {
    const id = `${name}:${key ? key(req) : req.ip}`;
    const now = Date.now();
    let b = hits.get(id);
    if (!b || b.reset <= now) { b = { count: 0, reset: now + windowMs }; hits.set(id, b) }
    b.count += 1;
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - b.count));
    if (b.count > max) {
      res.setHeader('Retry-After', Math.ceil((b.reset - now) / 1000));
      return res.status(429).json({ success: false, message: msg });
    }
    next();
  };
};

// Per-identifier key helper (e.g. login attempts per email/phone, not just per IP).
export const bodyKey = (field) => (req) => `${req.ip}|${String(req.body?.[field] ?? '').trim().toLowerCase().slice(0, 120)}`;
export const accountKey = (field) => (req) => String(req.body?.[field] ?? '').trim().toLowerCase().slice(0, 120) || req.ip;

// Periodically drop expired buckets so memory stays flat.
setInterval(() => {
  const now = Date.now();
  for (const m of stores) for (const [k, b] of m) if (b.reset <= now) m.delete(k);
}, 60_000).unref();

const min = 60_000;
export const limits = {
  global: rateLimit({ name: 'global', windowMs: min, max: 1200 }),
  login: rateLimit({ name: 'login-ip', windowMs: 15 * min, max: 60, message: 'Too many login attempts. Please try again in a few minutes.' }),
  loginAccount: rateLimit({ name: 'login-acct', windowMs: 15 * min, max: 10, key: accountKey('emailOrPhone'), message: 'Too many login attempts for this account. Please try again in 15 minutes or reset your password.' }),
  register: rateLimit({ name: 'register', windowMs: 60 * min, max: 15, message: 'Too many sign-ups from this network. Please try again later.' }),
  checkPhone: rateLimit({ name: 'check-phone', windowMs: 15 * min, max: 40 }),
  resetSend: rateLimit({ name: 'reset-send', windowMs: 60 * min, max: 10, message: 'Too many reset requests. Please try again later.' }),
  resetSendAccount: rateLimit({ name: 'reset-send-acct', windowMs: 60 * min, max: 3, key: accountKey('email'), message: 'A reset code was already sent. Please check your email or try again in an hour.' }),
  resetVerify: rateLimit({ name: 'reset-verify', windowMs: 60 * min, max: 20, message: 'Too many attempts. Please request a new code later.' }),
  adminLogin: rateLimit({ name: 'admin-login', windowMs: 15 * min, max: 10, message: 'Too many admin login attempts. Try again in 15 minutes.' }),
  order: rateLimit({ name: 'order', windowMs: 10 * min, max: 20, message: 'Too many order attempts. Please wait a few minutes.' }),
  coupon: rateLimit({ name: 'coupon', windowMs: 10 * min, max: 40, message: 'Too many coupon attempts. Please wait a few minutes.' }),
  aiDesign: rateLimit({ name: 'ai-design', windowMs: 60 * min, max: Number(process.env.AI_DESIGN_PER_HOUR) || 10, message: 'You have reached the AI design limit for now. Please try again in an hour.' }),
  aiChat: rateLimit({ name: 'ai-chat', windowMs: 10 * min, max: 40, message: 'Too many messages. Please slow down a little.' }),
  review: rateLimit({ name: 'review', windowMs: 60 * min, max: 6, message: 'Too many reviews from this network. Please try later.' }),
  form: rateLimit({ name: 'form', windowMs: 60 * min, max: 10, message: 'Too many submissions. Please try again later.' }),
  email: rateLimit({ name: 'email', windowMs: 60 * min, max: 8, message: 'Too many email requests. Please try again later.' }),
  perf: rateLimit({ name: 'perf', windowMs: min, max: 30 }),
};

// Hard daily ceiling on paid AI image generations across all users (protects the OpenAI bill).
let aiDay = '', aiCount = 0;
export const aiDailyCap = (req, res, next) => {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== aiDay) { aiDay = d; aiCount = 0 }
  const cap = Number(process.env.AI_DESIGN_DAILY_CAP) || 400;
  if (aiCount >= cap) return res.status(429).json({ success: false, message: 'AI Designer is very busy today. Please try again tomorrow or upload your own artwork.' });
  aiCount += 1;
  next();
};
