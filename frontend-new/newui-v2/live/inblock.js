/* ================= LIVE LAYER: real Ink Dapper backend =================
   Spliced into app.js (inside its block) by scripts/make-live.cjs, so it can use the
   design's state (S, P, COUPONS…) and helpers directly. */
const API = window.INK.api, CFG = window.INK.cfg;
const LV = { synced: null, csynced: null, wsynced: null, orders: null, credits: 0, ref: null, cpn: null, lh: 'home', busy: false, at: 0 };
const LVX = {}; // past-order items whose product is no longer in the catalogue

/* ---------- small helpers ---------- */
const fmtD = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) };
const onlyDigits10 = (v) => String(v == null ? '' : v).replace(/\D/g, '').slice(-10);
const maskName = (n) => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); if (!w.length) return 'Customer'; return w[0] + (w[1] ? ' ' + w[1].charAt(0).toUpperCase() + '.' : '') };
const pByOid = (oid) => P.find((p) => p.oid === String(oid));
function liveBusy(btn, on, label) {
  if (!btn) return;
  if (on) { btn._html = btn.innerHTML; btn.disabled = true; btn.classList.add('busy'); btn.innerHTML = `<span class="lvspin" aria-hidden="true"></span>${label || 'Please wait…'}` }
  else { btn.disabled = false; btn.classList.remove('busy'); if (btn._html != null) btn.innerHTML = btn._html }
}

/* ---------- honest numbers (replace the design's placeholder claims) ---------- */
function liveStat() { const xs = (window.INK.REV || []).filter((r) => r && +r.rating > 0); const n = xs.length; return { n, avg: n ? xs.reduce((a, r) => a + Math.min(5, +r.rating), 0) / n : 0 } }
function liveTrust() { const s = liveStat(); return s.n >= 3 ? [[`${s.avg.toFixed(1)} / 5 RATING`, `From ${s.n} verified reviews`]] : [['MADE IN INDIA', 'Printed in Vellore, Tamil Nadu']] }
function liveChip() { const s = liveStat(); return s.n >= 3 ? `<span style="color:#fbbf24">★</span> ${s.avg.toFixed(1)} · ${s.n} reviews` : 'Printed in India' }
function liveHeroStats() {
  const s = liveStat();
  const a = [[`<span data-count="${P.length}">0</span>`, 'Designs'], s.n >= 3 ? [`${s.avg.toFixed(1)}<span style="color:#fbbf24">★</span>`, 'Average rating'] : [`<span data-count="7">0</span>`, 'Day returns'], ['COD', 'Available']];
  return a.map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join('');
}
function liveAboutStat(k) {
  const s = liveStat();
  if (k === 'a') return `<b class="d">7</b><span>Day easy returns</span>`;
  if (k === 'b') return s.n >= 3 ? `<b class="d">${s.avg.toFixed(1)}<small>★</small></b><span>From ${s.n} reviews</span>` : `<b class="d">100%</b><span>Cotton, printed in India</span>`;
  return `<b class="d">${P.length}</b><span>Designs and counting</span>`;
}
function sizeRange() { return SIZES.length > 1 ? `${SIZES[0]} – ${SIZES[SIZES.length - 1]}` : (SIZES[0] || '') }

/* ---------- coupons from the backend (/coupon/available) ---------- */
function liveCoupons(into) {
  const o = into || {};
  Object.keys(o).forEach((k) => delete o[k]);
  (window.INK.CPN || []).forEach((c) => {
    if (!c || !c.code) return;
    const pct = /^perc/i.test(c.discountType || ''), v = +c.discountValue || 0, min = +c.minOrderAmount || 0, max = +c.maxDiscount > 0 ? +c.maxDiscount : (pct ? Infinity : v);
    const d = c.description || `${pct ? v + '% off' : 'Flat ₹' + v + ' off'}${min ? ' above ₹' + min : ''}${pct && max !== Infinity ? ' · up to ₹' + max : ''}`;
    o[String(c.code).toUpperCase()] = { t: pct ? 'pct' : 'flat', v, min, max, d };
  });
  return o;
}
// backend rule (services/pricing.js + couponController): coupon is worked out on the subtotal
function cpnAmt(c, sub) { return c && sub >= c.min ? Math.min(c.max, c.t === 'pct' ? Math.round((sub * c.v) / 100) : c.v, sub) : 0 }
function wcOn() { return !!COUPONS[WCODE] }
function wcTerms() { const c = COUPONS[WCODE]; if (!c) return ''; return `${c.min ? `On orders above ${rs(c.min)}` : 'On your first order'}${c.t === 'pct' && c.max !== Infinity ? ` · up to ${rs(c.max)} off` : ''}` }
function wcBig() { const c = COUPONS[WCODE]; return c ? (c.t === 'pct' ? c.v + '%' : '₹' + c.v) : '' }
function nlHead() {
  return wcOn() ? `<span class="d grad" style="font-size:64px;line-height:.9;flex:none">${wcBig()}</span><div><b>Off your first order</b><div class="mut" style="font-size:14px">${wcTerms()}</div></div>`
    : `<span class="d grad" style="font-size:56px;line-height:.9;flex:none">${I('gift')}</span><div><b>Member perks</b><div class="mut" style="font-size:14px">Early access to new drops and member-only offers</div></div>`;
}

/* ---------- session / profile ---------- */
function liveUser(u) { return { id: String(u._id || u.id || ''), name: u.name || '', email: u.email || '', phone: onlyDigits10(u.phone), avatar: typeof u.avatar === 'string' ? u.avatar : '' } }
function liveDropSession(msg) {
  try { localStorage.removeItem('token') } catch {}
  S.user = null; LV.synced = LV.csynced = LV.wsynced = null; LV.orders = null; LV.credits = 0; LV.ref = null;
  S.addr = []; save('addr', S.addr); save('user', null); acctUI();
  if (msg) toast(msg, 0, 1);
}
async function liveSession(quiet) {
  if (!window.INK.tok()) { if (S.user) { S.user = null; save('user', null); acctUI() } return false }
  const j = await API('/user/profile', {});
  if (!j.success) {
    if (j.authFail || /not authori|expired|jwt|login again|invalid (signature|token)/i.test(j.message || '')) liveDropSession(quiet ? '' : 'Please sign in again');
    return false;
  }
  const u = j.users || j.user || {};
  S.user = liveUser(u); LV.credits = Math.max(0, Math.floor(+u.creditPoints || 0)); LV.at = Date.now();
  save('user', S.user); acctUI();
  await Promise.all([liveCartPull(), liveWishPull(), liveAddrPull(u.savedAddresses), liveOrdersPull(), liveRefPull()]);
  counts();
  return true;
}
async function liveProfileSave(o) {
  const fd = new FormData();
  fd.append('name', o.name != null ? o.name : (S.user.name || ''));
  fd.append('phone', o.phone != null ? o.phone : (S.user.phone || ''));
  if (o.avatar) fd.append('avatar', o.avatar, 'avatar.jpg');
  const j = await API('/user/update-profile', null, { method: 'PUT', form: fd, timeout: 30000 });
  if (!j.success) { toast(j.message || 'Couldn’t save your profile. Please try again.', 0, 1); return false }
  const g = await API('/user/profile', {});
  if (g.success && (g.users || g.user)) S.user = liveUser(g.users || g.user);
  else { if (o.name != null) S.user.name = o.name; if (o.phone != null) S.user.phone = o.phone }
  save('user', S.user); acctUI(); if (cur === 'account') ptab();
  return true;
}
async function liveCredits() { const j = await API('/user/profile', {}); if (j.success && j.users) LV.credits = Math.max(0, Math.floor(+j.users.creditPoints || 0)) }

/* ---------- cart: guest bag stays local; signed in, every change mirrors to /cart ---------- */
const bkey = (l) => { const p = byId(l.id); return p && p.oid && !l.cx ? p.oid + '|' + l.s : '' };
const snapBag = () => { const m = {}; S.bag.forEach((l) => { const k = bkey(l); if (k) m[k] = (m[k] || 0) + l.q }); return m };
const snapCust = () => { const m = {}; S.bag.forEach((l) => { if (l.cx) m[l.cx] = { q: l.q, s: l.s } }); return m };
function upsertCust(id, c) {
  S.cust = (S.cust || []).filter((x) => x.id !== id);
  const thumb = (Array.isArray(c.reviewImageCustom) && c.reviewImageCustom[0]) || c.aiDesignUrl || c.rawDesignUrl || c.imageValue || 'img/tee-black.webp';
  S.cust.push({ id, name: c.name || 'Custom design tee', cat: 'custom', label: 'CUSTOM DESIGN', price: +c.price || PRICE_C, mrp: 0, n: 1, thumb, raw: c });
}
async function liveCartPull() {
  const j = await API('/cart/get', {});
  if (!j.success) return;
  const cd = j.cartData || {}, server = [];
  Object.keys(cd).forEach((oid) => { const p = pByOid(oid); if (!p) return; Object.keys(cd[oid] || {}).forEach((s) => { const q = Math.floor(+cd[oid][s] || 0); if (q > 0) server.push({ id: p.id, s, q }) }) });
  const merged = server.map((l) => ({ ...l }));
  S.bag.filter((l) => !l.cx && byId(l.id) && byId(l.id).oid).forEach((l) => { if (!merged.some((m) => m.id === l.id && m.s === l.s)) merged.push({ id: l.id, s: l.s, q: l.q }) });
  LV.synced = {}; server.forEach((l) => { const k = bkey(l); LV.synced[k] = (LV.synced[k] || 0) + l.q });
  const cust = []; LV.csynced = {};
  const cj = await API('/cart/get-custom', {});
  if (cj.success && cj.customData && typeof cj.customData === 'object') {
    Object.keys(cj.customData).forEach((k) => { const c = cj.customData[k]; const q = Math.floor(+(c && c.quantity) || 0); if (!c || q < 1) return; const id = 'cx-s' + k; upsertCust(id, c); cust.push({ id, s: c.size || 'M', q, cx: k }); LV.csynced[k] = { q, s: c.size || 'M' } });
  }
  S.bag = merged.concat(cust); save('bag', S.bag);
  liveSync();
}
async function liveWishPull() {
  const j = await API('/wishlist/get', {});
  if (!j.success) return;
  const wd = j.wishlistData || {}, ids = Object.keys(wd).filter((k) => +wd[k] > 0).map(pByOid).filter(Boolean).map((p) => p.id);
  LV.wsynced = new Set(ids);
  S.wish = new Set([...ids, ...S.wish].filter((id) => byId(id))); save('wish', [...S.wish]);
}
let syncT = 0, syncing = false, syncAgain = false;
function liveSync() { if (!S.user || !LV.synced) return; clearTimeout(syncT); syncT = setTimeout(liveSyncNow, 300) }
async function liveSyncNow() {
  if (syncing) { syncAgain = true; return }
  syncing = true;
  try {
    const now = snapBag(), was = LV.synced || {};
    LV.synced = { ...now };
    for (const k of new Set([...Object.keys(now), ...Object.keys(was)])) {
      const a = was[k] || 0, b = now[k] || 0; if (a === b) continue;
      const [itemId, size] = k.split('|');
      if (!a) { const r = await API('/cart/add', { itemId, size }); if (r.success && b > 1) await API('/cart/update', { itemId, size, quantity: b }) }
      else await API('/cart/update', { itemId, size, quantity: b });
    }
    const cn = snapCust(), cw = LV.csynced || {};
    LV.csynced = JSON.parse(JSON.stringify(cn));
    for (const k of new Set([...Object.keys(cn), ...Object.keys(cw)])) {
      const a = cw[k], b = cn[k];
      if (a && b && a.q === b.q && a.s === b.s) continue;
      await API('/cart/update-custom', { itemId: k, size: (b || a).s, quantity: b ? b.q : 0 });
    }
    if (LV.wsynced) {
      const wn = new Set([...S.wish].filter((id) => byId(id) && byId(id).oid)), ww = LV.wsynced;
      LV.wsynced = new Set(wn);
      for (const id of wn) if (!ww.has(id)) await API('/wishlist/add', { itemId: byId(id).oid });
      for (const id of ww) if (!wn.has(id) && byId(id)) await API('/wishlist/update', { itemId: byId(id).oid, quantity: 0 });
    }
  } finally { syncing = false; if (syncAgain) { syncAgain = false; liveSyncNow() } }
}

/* ---------- addresses (server keeps the 5 newest; delete is hidden on this device) ---------- */
const akey = (a) => (String(a.l1 || '').trim().toLowerCase() + '|' + String(a.pin || '').trim());
async function liveAddrPull(list) {
  if (!list) { const j = await API('/user/get-addresses', {}); if (!j.success) return; list = j.savedAddresses }
  const hide = new Set(load('addrx', [])), prev = S.addr || [];
  const srv = (Array.isArray(list) ? list : []).map((a) => ({ type: 'Home', name: [a.firstName, a.lastName].filter(Boolean).join(' ').trim(), phone: onlyDigits10(a.phone), l1: a.street || '', l2: '', city: a.city || '', state: a.state || '', pin: String(a.zipcode || ''), def: false, srv: 1 })).filter((a) => a.l1 && !hide.has(akey(a)));
  srv.forEach((a) => { const o = prev.find((x) => akey(x) === akey(a)); if (o) { a.type = o.type || a.type; a.def = !!o.def; a.l2 = o.l2 || ''; a.l1 = o.l1 || a.l1 } });
  prev.filter((x) => !x.srv && !srv.some((a) => akey(a) === akey(x))).forEach((x) => srv.push(x));
  if (srv.length && !srv.some((a) => a.def)) srv[0].def = true;
  S.addr = srv; save('addr', S.addr);
}
async function liveAddrSave(a) {
  const nm = String(a.name || '').trim().split(/\s+/);
  const j = await API('/user/save-address', { firstName: nm[0] || '', lastName: nm.slice(1).join(' '), email: (S.user && S.user.email) || '', street: [a.l1, a.l2].filter(Boolean).join(', '), city: a.city, state: a.state, zipcode: a.pin, country: 'India', phone: a.phone });
  if (j.success) { a.srv = 1; const hide = load('addrx', []).filter((k) => k !== akey(a)); save('addrx', hide) }
  return j;
}
function liveAddrHide(a) { if (!a) return; const hide = load('addrx', []); if (!hide.includes(akey(a))) hide.push(akey(a)); save('addrx', hide.slice(-30)) }

/* ---------- referral ---------- */
async function liveRefPull() {
  const j = await API('/user/referral', { userId: S.user && S.user.id });
  if (j.success) LV.ref = { code: j.referralCode || '', count: +j.referralCount || 0, pts: +j.rewardPoints || 0 };
}

/* ---------- orders ---------- */
const ST_IDX = { 'order placed': 0, packing: 1, packed: 1, shipped: 2, 'out for delivery': 3, delivered: 4 };
const oShort = (oid) => 'ID-' + String(oid).slice(-6).toUpperCase();
function mapOrder(o) {
  const oid = String(o._id || '');
  const items = (Array.isArray(o.items) ? o.items : []).map((it, i) => {
    const p = it && !it.isCustom ? (pByOid(it._id) || P.find((x) => x.name.toLowerCase() === String(it.name || '').trim().toLowerCase())) : null;
    let id;
    if (p) id = p.id;
    else {
      id = 'ox-' + oid.slice(-8) + '-' + i;
      const imgs = [].concat(it && (it.image || it.reviewImageCustom) || []).filter((u) => typeof u === 'string' && u);
      LVX[id] = { id, name: (it && it.name) || 'Ink Dapper tee', cat: 'custom', label: it && it.isCustom ? 'CUSTOM DESIGN' : 'INK DAPPER', price: +(it && it.price) || 0, mrp: 0, n: Math.max(1, imgs.length), imgs, gone: 1 };
    }
    return { id, s: (it && it.size) || '', q: Math.max(1, Math.floor(+(it && it.quantity) || 1)), pr: +(it && it.price) || (p ? p.price : 0) };
  });
  const st = ST_IDX[String(o.status || '').trim().toLowerCase()] ?? 0;
  const cod = /cod|cash/i.test(o.paymentMethod || '');
  const at = +o.date || Date.parse(o.date) || Date.now();
  const sub = items.reduce((a, l) => a + l.pr * l.q, 0), n = items.reduce((a, l) => a + l.q, 0);
  const total = Math.round(+o.amount || 0);
  let pr;
  if (o.pricing && typeof o.pricing === 'object') {
    const g = o.pricing;
    pr = { sub: +g.subtotal || sub, n, multi: +g.multiDiscount || 0, cpn: +g.couponDiscount || 0, cr: +g.creditUsed || +o.creditUsed || 0, ship: +g.shipping || 0, total: +g.total || total };
  } else {
    const multi = items.length > 1 || n > 1 ? Math.round(sub * MULTI) : 0, ship = cod ? COD_FEE : 0;
    const rest = Math.max(0, sub - multi + ship - total);
    pr = { sub, n, multi, cpn: o.couponCode ? rest : 0, cr: o.couponCode ? 0 : rest, ship, total };
  }
  pr.save = pr.multi + pr.cpn + pr.cr;
  const ros = String(o.returnOrderStatus || '');
  let act = null;
  if (/cancel/i.test(ros)) act = { k: 'cancel', r: o.cancelReason || '', done: /confirm/i.test(ros) };
  else if (/return/i.test(ros)) act = { k: 'return', r: o.returnReason || '', done: /confirm/i.test(ros) };
  const a = o.address || {};
  return {
    id: oShort(oid), oid, items, st, at, date: fmtD(at),
    eta: st === 4 ? fmtD(+o.deliveryDate || Date.parse(o.deliveryDate) || at) : fmtD(Date.parse(o.expectedDeliveryDate) || at + 7 * 864e5),
    ret: st === 4 && o.returnDate ? fmtD(o.returnDate) : '—',
    pay: cod ? 'Cash on delivery' : 'UPI · Razorpay', paid: !!o.payment, total, pr, cpn: o.couponCode || '', act,
    addr: { name: [a.firstName, a.lastName].filter(Boolean).join(' '), phone: onlyDigits10(a.phone), l1: a.street || '', l2: '', city: a.city || '', state: a.state || '', pin: String(a.zipcode || '') }
  };
}
async function liveOrdersPull() {
  const j = await API('/order/user-orders', {});
  if (!j.success || !Array.isArray(j.orders)) { if (LV.orders == null && S.user) LV.orders = []; return false }
  LV.orders = j.orders.map(mapOrder).sort((a, b) => b.at - a.at);
  return true;
}
async function liveOrderAct(o, k, reason) {
  const body = k === 'cancel' ? { orderId: o.oid, returnOrderStatus: 'Order Cancelled', cancelReason: reason } : { orderId: o.oid, returnOrderStatus: 'Order Returned', returnReason: reason };
  const j = await API('/order/user-orders', body);
  if (j.success && Array.isArray(j.orders)) LV.orders = j.orders.map(mapOrder).sort((a, b) => b.at - a.at);
  return j;
}

/* ---------- reviews ---------- */
function mapRev(r) {
  if (!r) return null;
  const p = pByOid(r.productId); if (!p) return null;
  let x = String(r.reviewDesc || ''), fit = '', sz = '';
  const m = /\n*—\s*Fit:\s*([^·\n]*?)\s*·\s*Size:\s*([A-Za-z0-9]+|—)\s*$/.exec(x);
  if (m) { x = x.slice(0, m.index).trim(); fit = FITS.includes(m[1].trim()) ? m[1].trim() : ''; sz = m[2] === '—' ? '' : m[2] }
  return { id: String(r._id), pid: p.id, st: Math.max(1, Math.min(5, Math.round(+r.rating || 0))), t: r.reviewSub || '', x, fit, sz, ph: [], name: maskName(r.usersName), by: '', ver: false, at: Date.parse(r.date) || 0 };
}
function liveReviews() { S.rev = (window.INK.REV || []).map(mapRev).filter(Boolean).sort((a, b) => b.at - a.at); RVN = -1 }
async function liveReviewPost(r) {
  const p = byId(r.pid);
  const extra = r.fit || r.sz ? `\n\n— Fit: ${r.fit || '—'} · Size: ${r.sz || '—'}` : '';
  const j = await API('/review/post', { productId: p.oid, rating: r.st, usersName: (S.user && S.user.name) || 'Customer', reviewSub: r.t || (r.x.split(/[.!?\n]/)[0] || '').slice(0, 60) || 'Review', reviewDesc: r.x + extra });
  if (j.success) { const g = await API('/review/get'); if (g.success && Array.isArray(g.products)) { window.INK.REV = g.products; liveReviews() } }
  return j;
}

/* ---------- sign-in gate: bag + wishlist need an account (same rule as the old site) ---------- */
const liveIn = () => !!(S.user && window.INK.tok());
function liveGate(a) {
  if (liveIn()) return false;
  try { sessionStorage.setItem('idp_pend', JSON.stringify(a)) } catch {}
  S.after = cur && !['login', 'signup', 'verify', 'forgot', 'reset'].includes(cur) ? cur : 'home';
  closeAll();
  toast(a.k === 'bag' ? 'Please sign in to add items to your bag' : 'Please sign in to save items to your wishlist', 0, 1);
  location.hash = 'login';
  return true;
}
function livePendRun() {
  let a = null;
  try { a = JSON.parse(sessionStorage.getItem('idp_pend') || 'null'); sessionStorage.removeItem('idp_pend') } catch {}
  if (!a || !liveIn()) return;
  if (a.k === 'bag') { const p = byId(a.id); if (p && !p.so) setTimeout(() => addToBag(a.id, a.s, a.q || 1), 400) }
  if (a.k === 'wish') {
    const ids = (a.ids || [a.id]).filter((id) => byId(id) && !S.wish.has(id));
    if (ids.length) { ids.forEach((id) => S.wish.add(id)); persist(); counts('wish'); setTimeout(() => toast(ids.length > 1 ? `${ids.length} styles saved to your wishlist` : 'Saved to wishlist'), 400) }
  }
}

/* ---------- auth ---------- */
async function liveLogin(id, pw) {
  const isPh = /^[6-9]\d{9}$/.test(id.replace(/\s/g, ''));
  const j = await API('/user/login', { emailOrPhone: isPh ? id.replace(/\s/g, '') : id.trim(), password: pw });
  if (!j.success || !j.token) return j;
  try { localStorage.setItem('token', j.token) } catch {}
  await liveSession(true);
  return j;
}
async function liveSignupStart(p) {
  const ph = await API('/user/check-phone', { phone: p.phone });
  if (!ph.success) return ph;
  return API('/email/send-verification-email', { email: p.email });
}
async function liveSignupFinish(p, code) {
  const v = await API('/email/verify-email', { email: p.email, token: String(code) });
  if (!v.success) return v;
  const j = await API('/user/register', { name: p.name, email: p.email, phone: p.phone, password: p.pw, referralCode: p.ref || '' });
  if (!j.success || !j.token) return j;
  try { localStorage.setItem('token', j.token) } catch {}
  await liveSession(true);
  return j;
}

/* ---------- newsletter, bulk, chat ---------- */
async function liveNl(email) {
  const j = await API('/newsletter/subscribe', { email });
  if (j.success || /already subscribed/i.test(j.message || '')) return { ok: true, already: !j.success };
  return { ok: false, message: j.message || 'Couldn’t subscribe right now. Please try again.' };
}
const chatHist = [];
async function liveChat(q) {
  const j = await API('/chat/ai', { message: q, history: chatHist.slice(-12) }, { timeout: 30000 });
  if (j.success && (j.reply || j.message)) { const a = String(j.reply || j.message); chatHist.push({ role: 'user', content: q }, { role: 'assistant', content: a }); return a }
  return '';
}
const mdLite = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

/* ---------- checkout: COD + Razorpay ---------- */
const loadRzp = () => new Promise((ok) => { if (window.Razorpay) return ok(true); const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = () => ok(true); s.onerror = () => ok(false); document.head.appendChild(s) });
function orderItems() {
  return S.bag.map((l) => {
    const p = byId(l.id);
    if (l.cx) { const c = (p && p.raw) || {}; return { ...c, name: c.name || (p && p.name) || 'Custom tee', size: l.s, quantity: l.q, price: PRICE_C, isCustom: true } }
    return { ...(p.raw || {}), _id: p.oid, size: l.s, quantity: l.q };
  });
}
async function livePlace(pm, f, btn) {
  if (!S.user || !window.INK.tok()) { S.after = 'checkout'; toast('Please sign in to place your order', 0, 1); location.hash = 'login'; return }
  if (LV.busy) return;
  const gone = S.bag.find((l) => !l.cx && (!byId(l.id) || byId(l.id).so));
  if (gone) { toast(`${byId(gone.id) ? byId(gone.id).name : 'An item'} is sold out — please remove it from your bag`, 0, 1); return }
  const x = priceOf(pm);
  const nm = f.name.trim().split(/\s+/);
  const address = { firstName: nm[0] || '', lastName: nm.slice(1).join(' '), email: f.email, street: f.street, city: f.city, state: f.state, zipcode: f.pin, country: 'India', phone: f.phone };
  const body = { items: orderItems(), address, amount: x.total, couponCode: x.cpn ? S.cpn : '' };
  LV.busy = true; liveBusy(btn, true, pm === 'cod' ? 'Placing your order…' : 'Opening secure payment…');
  const stop = (msg) => { LV.busy = false; liveBusy(btn, false); if (msg) toast(msg, 0, 1) };
  try {
    if (S.cpn && x.cpn) { const v = await API('/coupon/validate', { code: S.cpn, orderAmount: x.sub, productIds: S.bag.map((l) => byId(l.id) && byId(l.id).oid).filter(Boolean) }); if (!v.success) { S.cpn = ''; LV.cpn = null; stop(v.message || 'That coupon can’t be used any more'); LV.coUpd && LV.coUpd(); return } }
    if (x.cr > 0) { const c = await API('/order/credit-clear', {}); if (!c.success) return stop(c.message || 'Couldn’t apply your credit points. Turn them off and try again.') }
    const done = async (j) => {
      const prev = LV.orders ? LV.orders.map((o) => o.oid) : [];
      await Promise.all([liveOrdersPull(), liveCredits()]);
      const mine = j && j.orderId ? (LV.orders || []).find((o) => o.oid === String(j.orderId)) : (LV.orders || []).find((o) => !prev.includes(o.oid));
      S.order = { id: mine ? mine.id : 'Confirmed', total: x.total, lines: S.bag.length, name: nm[0] || '', pay: pm, first: S.bag[0] && S.bag[0].id, count: bagCount(), items: S.bag.map((l) => ({ ...l, pr: byId(l.id) ? byId(l.id).price : 0 })), date: fmtD(Date.now()), payl: pm === 'cod' ? 'Cash on delivery' : 'UPI · Razorpay', pr: x, cpn: x.cpn ? S.cpn : '', addr: { name: f.name, phone: f.phone, l1: f.street, l2: '', city: f.city, state: f.state, pin: f.pin } };
      S.cpn = ''; LV.cpn = null; S.useCr = false;
      S.bag = []; LV.synced = {}; LV.csynced = {}; save('bag', S.bag); counts();
      LV.busy = false; location.hash = 'done';
    };
    if (pm === 'cod') {
      const j = await API('/order/place', body, { timeout: 30000 });
      if (!j.success) return stop(j.message || 'Couldn’t place the order. Please try again.');
      return done(j);
    }
    const r = await API('/order/razorpay', body, { timeout: 30000 });
    if (!r.success || !r.order) return stop(r.message || 'Couldn’t start the payment. Please try again.');
    if (!(await loadRzp())) return stop('The payment window didn’t load. Check your connection and try again.');
    const o = r.order;
    const rz = new window.Razorpay({
      key: CFG.rzpKey, amount: o.amount, currency: o.currency || 'INR', name: 'Ink Dapper', description: 'Order payment', order_id: o.id, receipt: o.receipt,
      prefill: { name: f.name, email: f.email, contact: f.phone }, theme: { color: '#f97316' },
      handler: async (resp) => {
        liveBusy(btn, false); liveBusy(btn, true, 'Confirming payment…');
        const v = await API('/order/verify-razorpay', { ...resp, razorpay_order_id: resp.razorpay_order_id || o.id, ...body }, { timeout: 30000 });
        if (v.success) return done(v);
        stop(v.message || 'We couldn’t confirm the payment yet. If money was taken, it will show in My Orders shortly.');
        liveOrdersPull();
      },
      modal: { ondismiss: () => stop('Payment cancelled — your bag is still here') }
    });
    rz.on && rz.on('payment.failed', (e) => toast((e && e.error && e.error.description) || 'Payment failed. Please try another method.', 0, 1));
    rz.open();
  } catch (e) { stop('Something went wrong. Please try again.') }
}

/* ---------- studio: AI Design + Custom stay on the existing live tools (unchanged by rule) ---------- */
function liveStudio(h) {
  const to = h === 'custom' ? CFG.studioCustom : CFG.studioAI;
  try { history.replaceState(null, '', location.pathname + location.search + '#' + (LV.lh && LV.lh !== h ? LV.lh : 'home')) } catch {}
  location.assign(to);
}

/* ---------- sold out ---------- */
function liveSoldPdp(p) {
  if (!p || !p.so) return;
  ['#addBag', '#addBag2', '#buyNow'].forEach((s) => { const b = $(s); if (b) { b.disabled = true; b.classList.add('sold'); b.innerHTML = s === '#buyNow' ? 'Sold out' : `${I('x')} Sold out` } });
  $$('[data-combo]').forEach((b) => (b.disabled = true));
}

/* ---------- fresh data after boot (catalogue refresh, late reviews/coupons/images) ---------- */
addEventListener('inkdata', () => {
  const I2 = window.INK;
  if (I2.P && I2.P !== P && I2.P.length) { P.splice(0, P.length, ...I2.P); Object.keys(CATS).forEach((k) => delete CATS[k]); Object.assign(CATS, I2.CATS) }
  liveCoupons(COUPONS); liveReviews();
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (!typing && !['checkout', 'login', 'signup', 'verify', 'forgot', 'reset', 'contact', 'bulk', 'chat'].includes(cur)) route2();
  applyLogo();
});

/* account pages: refresh orders / points / referral when opened (at most every 30 s) */
function liveFresh() {
  if (!S.user || (LV.orders && Date.now() - LV.at < 30000)) return;
  LV.at = Date.now(); const mk = cur;
  Promise.all([liveOrdersPull(), liveCredits(), liveRefPull()]).then(() => { if (cur === mk) route2() });
}

/* ==== BOOT ==== */
liveReviews();
if (!window.INK.tok() && S.user) { S.user = null; save('user', null) }
/* guests can't keep a bag or wishlist: clear anything left from before sign-in was required */
if (!window.INK.tok() && (S.bag.length || S.wish.size)) { S.bag = []; S.wish = new Set(); save('bag', []); save('wish', []); counts() }
S.bag = S.bag.filter((l) => l.cx ? false : !!byId(l.id));
S.wish = new Set([...S.wish].filter((id) => byId(id)));
if (window.INK.tok()) liveSession(true).then((ok) => { if (ok && ['account', 'orders', 'od', 'bag', 'checkout', 'wishlist'].includes(cur)) route2() });
/* Style Swipe result for guests: "Sign in to save" keeps the liked styles and saves them after sign-in */
document.addEventListener('click', (e) => { const a = e.target.closest('[data-swsave]'); if (!a) return; e.preventDefault(); if (liveGate({ k: 'wish', ids: a.dataset.swsave.split(',').filter(Boolean) })) S.after = 'wishlist' });
/* chat button hides while the footer's bottom bar ("Back to top") is on screen */
(() => { const fb = $('.fb'); if (fb && 'IntersectionObserver' in window) new IntersectionObserver(([e]) => document.body.classList.toggle('ftin', e.isIntersecting)).observe(fb) })();
