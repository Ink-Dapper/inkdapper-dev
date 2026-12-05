import express from 'express';
import { config } from '../config.js';
import { ah, rateLimit, requireSession } from '../middleware.js';
import { createSession } from '../services/tokens.js';

/**
 * Autopilot has no user database of its own: it trusts the Ink Dapper admin.
 * A token is valid if the store's adminAuth middleware accepts it
 * (GET /api/admin/test). The store token is exchanged for an Autopilot session.
 */
const verifyStoreAdminToken = async (token) => {
  try {
    const res = await fetch(`${config.storeApiUrl}/api/admin/test`, {
      headers: { token },
      signal: AbortSignal.timeout(8000),
    });
    const json = await res.json().catch(() => ({}));
    return res.ok && json.success === true;
  } catch (err) {
    const e = new Error(`Cannot reach the Ink Dapper backend at ${config.storeApiUrl} — is it running?`);
    e.status = 503;
    throw e;
  }
};

const router = express.Router();
const limiter = rateLimit({ windowMs: 10 * 60000, max: 20 });

router.post(
  '/sso',
  limiter,
  ah(async (req, res) => {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ success: false, message: 'Missing admin token' });
    if (!(await verifyStoreAdminToken(token))) {
      return res.status(401).json({ success: false, message: 'Your admin session has expired — log in to the admin panel again' });
    }
    res.json({ success: true, session: createSession({ via: 'sso' }) });
  })
);

router.post(
  '/login',
  limiter,
  ah(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password are required' });
    let json = {};
    try {
      const r = await fetch(`${config.storeApiUrl}/api/user/admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(8000),
      });
      json = await r.json().catch(() => ({}));
    } catch {
      return res.status(503).json({ success: false, message: `Cannot reach the Ink Dapper backend at ${config.storeApiUrl}` });
    }
    if (!json.success || !json.token) return res.status(401).json({ success: false, message: json.message || 'Invalid credentials' });
    res.json({ success: true, session: createSession({ via: 'login' }) });
  })
);

router.get('/me', requireSession, (req, res) => res.json({ success: true, session: req.session }));

export default router;
