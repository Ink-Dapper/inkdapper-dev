const KEY = 'autopilot_session';

export const session = {
  get: () => localStorage.getItem(KEY) || '',
  set: (t) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};

export const isEmbedded = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const request = async (method, path, body) => {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session.get() ? { Authorization: `Bearer ${session.get()}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = {};
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  if (res.status === 401 && path.startsWith('/app')) {
    session.clear();
    window.dispatchEvent(new Event('autopilot:logout'));
  }
  if (!res.ok || json.success === false) throw new ApiError(json.message || `Request failed (${res.status})`, res.status, json.code);
  return json;
};

export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  patch: (p, b = {}) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
};

// ── formatting helpers ──────────────────────────────────────────────────────
export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const num = (n) => (Number(n) || 0).toLocaleString('en-IN');

export const timeAgo = (d) => {
  if (!d) return '—';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 0) return `in ${humanize(-s)}`;
  if (s < 45) return 'just now';
  return `${humanize(s)} ago`;
};
const humanize = (s) => {
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};

export const dateTime = (d) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—';

/** value for <input type="datetime-local"> in the browser's local time */
export const toLocalInput = (d) => {
  const x = d ? new Date(d) : new Date(Date.now() + 3600000);
  const off = x.getTimezoneOffset() * 60000;
  return new Date(x.getTime() - off).toISOString().slice(0, 16);
};
