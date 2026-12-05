import crypto from 'crypto';
import { verifySession } from './services/tokens.js';
import { getSettings } from './services/settings.js';

export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const requireSession = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ success: false, message: 'Please sign in' });
  try {
    req.session = verifySession(token);
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Session expired — please sign in again' });
  }
};

/** For n8n / external automation tools: header `x-api-key`. */
export const requireApiKey = ah(async (req, res, next) => {
  const given = String(req.headers['x-api-key'] || '');
  const { api } = await getSettings();
  const ok =
    api.key && given.length === api.key.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(api.key));
  if (!ok) return res.status(401).json({ success: false, message: 'Invalid API key' });
  next();
});

/** Tiny in-memory rate limiter (per IP + route). */
export const rateLimit = ({ windowMs = 60000, max = 20 } = {}) => {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > max) return res.status(429).json({ success: false, message: 'Too many requests, slow down' });
    next();
  };
};

export const errorHandler = (err, req, res, _next) => {
  const status = err.status || (err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500);
  if (status >= 500) console.error('[api]', req.method, req.originalUrl, err);
  res.status(status).json({
    success: false,
    message: err.code === 'AI_NOT_CONFIGURED' ? err.message : status >= 500 ? err.message || 'Something went wrong' : err.message,
    code: err.code,
  });
};
