import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const b64url = (buf) => Buffer.from(buf).toString('base64url');

/** Compact HMAC-signed token for public links (unsubscribe). */
export const signLinkToken = (data) => {
  const body = b64url(JSON.stringify(data));
  const sig = crypto.createHmac('sha256', config.sessionSecret).update(`link:${body}`).digest('base64url').slice(0, 22);
  return `${body}.${sig}`;
};

export const verifyLinkToken = (token) => {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', config.sessionSecret).update(`link:${body}`).digest('base64url').slice(0, 22);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
};

export const randomToken = (bytes = 18) => crypto.randomBytes(bytes).toString('base64url');

// ── admin sessions ──────────────────────────────────────────────────────────
export const createSession = (payload = {}) =>
  jwt.sign({ role: 'admin', ...payload }, config.sessionSecret, { expiresIn: '12h', issuer: 'autopilot' });

export const verifySession = (token) => jwt.verify(token, config.sessionSecret, { issuer: 'autopilot' });

// ── store → autopilot event signatures ─────────────────────────────────────
export const verifyEventSignature = ({ timestamp, signature, rawBody }) => {
  if (!timestamp || !signature || !rawBody) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return false;
  const expected = crypto.createHmac('sha256', config.eventSecret).update(`${timestamp}.${rawBody}`).digest('hex');
  const given = String(signature).replace(/^sha256=/, '');
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
};

export const signOutgoing = (secret, body) => {
  const ts = Date.now().toString();
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  return { ts, sig: `sha256=${sig}` };
};
