import crypto from 'crypto';

// In-memory OTP store: each code expires after 10 minutes and is burned after
// 5 wrong guesses, so the 6-digit code cannot be brute-forced.
const TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_ENTRIES = 50000;
const tokenStore = new Map();

const sweep = () => {
  const now = Date.now();
  for (const [k, v] of tokenStore) if (v.expires < now) tokenStore.delete(k);
};
setInterval(sweep, 5 * 60 * 1000).unref();

const keyOf = (email) => String(email || '').trim().toLowerCase();

export const saveVerificationToken = async (email, token) => {
  if (tokenStore.size >= MAX_ENTRIES) sweep();
  tokenStore.set(keyOf(email), { token: String(token), expires: Date.now() + TTL_MS, attempts: 0 });
};

// Returns true only for the right, unexpired code; a used code cannot be reused.
export const checkVerificationToken = async (email, token) => {
  const key = keyOf(email);
  const entry = tokenStore.get(key);
  if (!entry || entry.expires < Date.now()) { tokenStore.delete(key); return false; }
  const a = Buffer.from(String(token ?? ''));
  const b = Buffer.from(entry.token);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (ok) { tokenStore.delete(key); return true; }
  entry.attempts += 1;
  if (entry.attempts >= MAX_ATTEMPTS) tokenStore.delete(key);
  return false;
};

// Kept for older callers.
export const getVerificationToken = async (email) => tokenStore.get(keyOf(email))?.token;
