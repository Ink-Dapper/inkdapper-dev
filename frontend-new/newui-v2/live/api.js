/* Ink Dapper storefront · live data layer.
   Loads the real catalogue (and reviews, coupons, section images) from the backend,
   then starts app.js. Works with both the current live backend and the hardened one:
   always sends the `token` header, always reads the JSON body and checks `success`. */
(function () {
  'use strict';
  var W = window, LS = W.localStorage;
  var CFG = W.INK_CFG = Object.assign({
    api: 'https://api.inkdapper.com/api',
    site: 'https://www.inkdapper.com',
    rzpKey: '',
    studioAI: 'https://www.inkdapper.com/ai-designer',
    studioCustom: 'https://www.inkdapper.com/custom',
    build: 'dev'
  }, W.INK_CFG || {});
  // local testing only: ?api=http://127.0.0.1:8790/api (never honoured on the real domain)
  try {
    var q = new URLSearchParams(location.search).get('api');
    if (q && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) CFG.api = q.replace(/\/$/, '');
  } catch (e) {}

  var rd = function (k, d) { try { var v = JSON.parse(LS.getItem(k)); return v == null ? d : v } catch (e) { return d } };
  var wr = function (k, v) { try { LS.setItem(k, JSON.stringify(v)) } catch (e) {} };
  var tok = function () { try { return LS.getItem('token') || '' } catch (e) { return '' } };

  /* fetch wrapper: never throws; returns the JSON body (or {success:false,message}) */
  function api(path, body, o) {
    o = o || {};
    var method = o.method || (body === undefined ? 'GET' : 'POST');
    var h = { Accept: 'application/json', 'X-Device-Type': /Mobi|Android/i.test(navigator.userAgent) ? 'mobile' : 'desktop' };
    var t = tok(); if (t) h.token = t;
    var init = { method: method, headers: h };
    if (o.form) init.body = o.form;
    else if (method !== 'GET') { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body || {}) }
    var ctl = W.AbortController ? new AbortController() : null;
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort() }, o.timeout || 20000) }
    return fetch(CFG.api + path, init).then(function (r) {
      return r.text().then(function (txt) {
        var j; try { j = JSON.parse(txt) } catch (e) { j = null }
        if (!j || typeof j !== 'object') j = { success: false, message: r.ok ? 'Unexpected response from the server.' : 'Server error (' + r.status + '). Please try again.' };
        j._status = r.status;
        if (r.status === 401 && t) { j.authFail = true }
        if (r.status === 429 && !j.message) j.message = 'Too many attempts. Please wait a minute and try again.';
        return j;
      });
    }).catch(function () { return { success: false, net: true, message: 'Network problem. Check your connection and try again.' } });
  }

  /* ---------- catalogue mapping ---------- */
  // The approved design was built around these 12 tees; keep their short ids so its
  // colour maps, hero/featured picks and blur placeholders keep working. New products use their slug.
  var DID = {
    'blue-acid-wash-tees': 'blue', 'black-acid-wash-tees': 'bacid', 'green-acid-wash-tees': 'green',
    'maroon-solid-tees': 'maroon', 'black-solid-tees': 'bsolid', 'mustard-solid-tees': 'mustard',
    'white-solid-tees': 'white', 'beige-solid-tees': 'beige', 'caramel-solid-tees': 'caramel',
    'black-custom-tees-008': 'bcustom', 'maroon-custom-tees-002': 'mcustom', 'kaalam-oversized-graphic-tee': 'kaalam'
  };
  var SUB = {
    acidwash: ['acid', 'Acid Wash', 'ACID WASH', 'Oversized fit, vintage acid wash'],
    solidoversized: ['solid', 'Solid Oversized', 'SOLID OVERSIZED', 'Oversized fit, drop shoulder'],
    customtshirt: ['custom', 'Custom Prints', 'CUSTOM PRINT', 'Oversized fit, printed graphic'],
    oversizedtshirt: ['oversized', 'Oversized Tees', 'OVERSIZED', 'Oversized fit, drop shoulder'],
    quotesdesigns: ['quotes', 'Quote Designs', 'QUOTE DESIGN', 'Oversized fit, printed quote'],
    plaintshirt: ['plain', 'Plain Tees', 'PLAIN TEE', 'Regular fit, 100% cotton'],
    polotshirt: ['polo', 'Polo Tees', 'POLO', 'Regular fit, polo collar'],
    hoddies: ['hoodies', 'Hoodies', 'HOODIE', 'Relaxed fit hoodie'],
    sweattshirts: ['sweats', 'Sweatshirts', 'SWEATSHIRT', 'Relaxed fit sweatshirt']
  };
  var COLWORDS = { black: 'Black', white: 'White', beige: 'Beige', brown: 'Brown', caramel: 'Brown', yellow: 'Yellow', mustard: 'Yellow', green: 'Green', blue: 'Blue', navy: 'Blue', maroon: 'Maroon', red: 'Maroon' };
  var SZ_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
  var slugify = function (s) { return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') };

  function mapProducts(list) {
    var xs = (list || []).filter(function (p) { return p && p._id && p.name && typeof p.price === 'number' });
    xs.sort(function (a, b) {
      var pa = typeof a.position === 'number' ? a.position : 1e9, pb = typeof b.position === 'number' ? b.position : 1e9;
      return pa - pb || (b.date || 0) - (a.date || 0);
    });
    var CATS = {}, P = [], sizes = {}, bestN = 0, used = {};
    xs.forEach(function (r) {
      var sub = SUB[String(r.subCategory || '').toLowerCase()] || null;
      var key = sub ? sub[0] : (slugify(r.subCategory) || 'more');
      var catName = sub ? sub[1] : (r.subCategory || 'More styles');
      if (!CATS[key]) CATS[key] = catName;
      var slug = r.slug || slugify(r.name);
      var id = DID[slug] || slug || String(r._id);
      if (used[id]) id = id + '-' + String(r._id).slice(-4);
      used[id] = 1;
      var imgs = (Array.isArray(r.image) ? r.image : []).filter(function (u) { return typeof u === 'string' && u });
      var sz = (Array.isArray(r.sizes) && r.sizes.length ? r.sizes : ['S', 'M', 'L', 'XL']).slice().sort(function (a, b) { return SZ_ORDER.indexOf(a) - SZ_ORDER.indexOf(b) });
      sz.forEach(function (s) { sizes[s] = 1 });
      var col = '';
      if (!DID[slug]) {
        var c0 = (Array.isArray(r.colors) && r.colors[0]) || '';
        var w = (String(c0 || r.name).toLowerCase().match(/[a-z]+/g) || []).find(function (x) { return COLWORDS[x] });
        col = w ? COLWORDS[w] : '';
      }
      var p = {
        id: id, oid: String(r._id), slug: slug, did: DID[slug] || '',
        name: String(r.name).replace(/\s+$/, ''), cat: key, label: sub ? sub[2] : String(catName).toUpperCase(),
        price: r.price, mrp: r.beforePrice && r.beforePrice > r.price ? r.beforePrice : 0,
        n: Math.max(1, imgs.length), imgs: imgs, fit: sub ? sub[3] : 'Premium cotton tee',
        desc: r.description || '', sizes: sz, so: !!r.soldout, raw: r
      };
      if (col) p.col = col;
      if (r.bestseller) p.best = ++bestN;
      P.push(p);
    });
    // keep the design's three signature lines first, in its order
    var ordered = {};
    ['acid', 'solid', 'custom'].forEach(function (k) { if (CATS[k]) ordered[k] = CATS[k] });
    Object.keys(CATS).forEach(function (k) { if (!ordered[k]) ordered[k] = CATS[k] });
    var SIZES = SZ_ORDER.filter(function (s) { return sizes[s] });
    return { P: P, CATS: ordered, SIZES: SIZES.length ? SIZES : ['S', 'M', 'L', 'XL'] };
  }

  var INK = W.INK = { cfg: CFG, api: api, tok: tok, rd: rd, wr: wr, mapProducts: mapProducts, P: [], CATS: {}, SIZES: [], REV: null, CPN: null, SI: null };

  /* ---------- boot: products first (required), the rest with a short wait ---------- */
  var PK = 'idp_pcache', RK = 'idp_rcache', SK = 'idp_scache', CK = 'idp_ccache';
  var cacheP = rd(PK, null);
  var withTimeout = function (p, ms, dflt) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(dflt) }, ms) })]) };
  var getList = function (path, key, ck, okFn) {
    return api(path, undefined, { timeout: 12000 }).then(function (j) {
      if (j && j.success && okFn(j)) { wr(ck, { t: Date.now(), d: j }); return j }
      return null;
    });
  };
  var fP = getList('/product/list', 'products', PK, function (j) { return Array.isArray(j.products) });
  var fR = getList('/review/get', 'products', RK, function (j) { return Array.isArray(j.products) });
  var fC = getList('/coupon/available', 'coupons', CK, function (j) { return Array.isArray(j.coupons) });
  var fS = getList('/section-images', 'images', SK, function (j) { return j.images && typeof j.images === 'object' });

  function apply(pj, rj, cj, sj) {
    var m = mapProducts(pj.products);
    INK.P = m.P; INK.CATS = m.CATS; INK.SIZES = m.SIZES;
    INK.REV = rj ? rj.products : (rd(RK, null) || { d: { products: [] } }).d.products;
    INK.CPN = cj ? cj.coupons : ((rd(CK, null) || { d: {} }).d.coupons || null);
    var s = sj || (rd(SK, null) || {}).d;
    INK.SI = s ? { images: s.images || {}, meta: s.meta || {} } : null;
  }
  function start() {
    var s = document.createElement('script');
    s.src = 'app.js?v=' + encodeURIComponent(CFG.build);
    document.body.appendChild(s);
  }
  function fail() {
    var b = document.getElementById('bootfail');
    if (b) { b.hidden = false; return }
    var d = document.createElement('div');
    d.id = 'bootfail';
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;background:#09090a;color:#f5f2ed;font:16px/1.5 Outfit,system-ui,sans-serif;text-align:center;padding:24px';
    d.innerHTML = '<div><div style="font:400 44px/1 \'Bebas Neue\',sans-serif;letter-spacing:.02em;margin-bottom:10px">WE CAN’T REACH THE STORE</div><p style="color:#b4aea8;margin:0 0 18px">Check your connection and try again.</p><button type="button" style="height:48px;padding:0 24px;border:0;border-radius:14px;font:800 15px Outfit,system-ui,sans-serif;color:#120a03;background:linear-gradient(135deg,#f97316,#f59e0b);cursor:pointer">Try again</button></div>';
    d.querySelector('button').onclick = function () { location.reload() };
    document.body.appendChild(d);
  }

  var fresh = cacheP && cacheP.d && Date.now() - cacheP.t < 10 * 60 * 1000;
  if (fresh) {
    // instant start from a recent catalogue; refresh quietly for the next visit / live re-render
    apply(cacheP.d, null, null, null);
    start();
    Promise.all([fP, fR, fC, fS]).then(function (a) {
      var changed = a[0] && JSON.stringify(a[0].products) !== JSON.stringify(cacheP.d.products);
      if (a[0]) apply(a[0], a[1], a[2], a[3]); else { if (a[1]) INK.REV = a[1].products; if (a[2]) INK.CPN = a[2].coupons; if (a[3]) INK.SI = { images: a[3].images || {}, meta: a[3].meta || {} } }
      INK.fresh = { products: !!changed };
      W.dispatchEvent(new CustomEvent('inkdata', { detail: { products: !!changed } }));
    });
  } else {
    fP.then(function (pj) {
      var use = pj || (cacheP && cacheP.d);
      if (!use) { fail(); return }
      return Promise.all([withTimeout(fR, 2500, null), withTimeout(fC, 1500, null), withTimeout(fS, 1500, null)]).then(function (a) {
        apply(use, a[0], a[1], a[2]);
        start();
        // anything that missed the short wait re-renders when it lands
        Promise.all([fR, fC, fS]).then(function (b) {
          var late = (!a[0] && b[0]) || (!a[1] && b[1]) || (!a[2] && b[2]);
          if (!late) return;
          if (b[0]) INK.REV = b[0].products; if (b[1]) INK.CPN = b[1].coupons; if (b[2]) INK.SI = { images: b[2].images || {}, meta: b[2].meta || {} };
          W.dispatchEvent(new CustomEvent('inkdata', { detail: {} }));
        });
      });
    });
  }
})();
