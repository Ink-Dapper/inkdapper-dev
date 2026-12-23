// Blocks MongoDB operator injection: request input like {"email": {"$ne": null}}
// would otherwise turn a lookup into "match any user". Keys starting with "$"
// or containing "." are removed from body, query and params.
const clean = (v, depth = 0) => {
  if (depth > 20 || v === null || typeof v !== 'object') return v;
  if (Buffer.isBuffer(v)) return v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = clean(v[i], depth + 1); return v }
  for (const k of Object.keys(v)) {
    if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor' || k === 'prototype') delete v[k];
    else v[k] = clean(v[k], depth + 1);
  }
  return v;
};

const sanitize = (req, _res, next) => {
  if (req.body) clean(req.body);
  if (req.query) clean(req.query);
  if (req.params) clean(req.params);
  next();
};

export default sanitize;
