{
/* ---------- data (live catalogue snapshot) ---------- */
const P = [
  { id: 'kaalam', name: 'KAALAM — Oversized Graphic Tee', cat: 'custom', label: 'CUSTOM PRINT', price: 599, mrp: 699, n: 3, fit: 'Oversized fit, printed graphic', best: 5 },
  { id: 'mcustom', name: 'Maroon Custom Tees 002', cat: 'custom', label: 'CUSTOM PRINT', price: 449, mrp: 599, n: 4, fit: 'Oversized fit, printed graphic' },
  { id: 'bcustom', name: 'Black Custom Tees 008', cat: 'custom', label: 'CUSTOM PRINT', price: 449, mrp: 594, n: 4, fit: 'Oversized fit, printed graphic', best: 4 },
  { id: 'caramel', name: 'Caramel Solid Tees', cat: 'solid', label: 'SOLID OVERSIZED', price: 399, mrp: 499, n: 4, fit: 'Oversized fit, drop shoulder' },
  { id: 'beige', name: 'Beige Solid Tees', cat: 'solid', label: 'SOLID OVERSIZED', price: 399, mrp: 449, n: 4, fit: 'Oversized fit, drop shoulder' },
  { id: 'white', name: 'White Solid Tees', cat: 'solid', label: 'SOLID OVERSIZED', price: 449, mrp: 599, n: 4, fit: 'Oversized fit, drop shoulder' },
  { id: 'mustard', name: 'Mustard Solid Tees', cat: 'solid', label: 'SOLID OVERSIZED', price: 499, mrp: 599, n: 4, fit: 'Oversized fit, drop shoulder' },
  { id: 'bsolid', name: 'Black Solid Tees', cat: 'solid', label: 'SOLID OVERSIZED', price: 449, mrp: 599, n: 4, fit: 'Oversized fit, drop shoulder' },
  { id: 'maroon', name: 'Maroon Solid Tees', cat: 'solid', label: 'SOLID OVERSIZED', price: 399, mrp: 0, n: 4, fit: 'Oversized fit, drop shoulder' },
  { id: 'blue', name: 'Blue Acid Wash Tees', cat: 'acid', label: 'ACID WASH', price: 599, mrp: 699, n: 4, fit: 'Oversized fit, vintage acid wash', best: 1 },
  { id: 'bacid', name: 'Black Acid Wash Tees', cat: 'acid', label: 'ACID WASH', price: 599, mrp: 699, n: 4, fit: 'Oversized fit, vintage acid wash', best: 2 },
  { id: 'green', name: 'Green Acid Wash Tees', cat: 'acid', label: 'ACID WASH', price: 599, mrp: 699, n: 4, fit: 'Oversized fit, vintage acid wash', best: 3 }
];
const CATS = { acid: 'Acid Wash', solid: 'Solid Oversized', custom: 'Custom Prints' };
const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const FREE = 999;
/* v4: real storefront rules (backend services/pricing.js): 7% off when the bag has 2+ tees, prepaid delivery free, COD ₹49, 5 credit points per item */
const MULTI = 0.07, COD_FEE = 49, PTS = 5;
const HEX = { blue: '#7d97c4', bacid: '#3b3b40', green: '#8aa58a', caramel: '#b98455', beige: '#dccbb0', white: '#f2efe8', mustard: '#e3a52a', bsolid: '#161616', maroon: '#6e2030' };
const cname = (p) => p.name.replace(/ (Acid Wash|Solid) Tees$/, '');
const sibs = (p) => (p.cat === 'custom' ? [] : P.filter((x) => x.cat === p.cat));
const SG = [['XS', 36, 42, 27, 19.6, 7.8], ['S', 38, 44, 28, 20.8, 8], ['M', 40, 46, 29, 22, 8.5], ['L', 42, 48, 30, 23.2, 9], ['XL', 44, 50, 30.5, 24, 9.5]];
const best = () => P.filter((p) => p.best).sort((a, b) => a.best - b.best);
const byId = (id) => P.find((p) => p.id === id) || (S.cust || []).find((p) => p.id === id);
/* editorial photos come from the admin-controlled image slots (slots.js) */
const SL = window.INK_SLOTS;
const slot = (id) => (SL ? SL.get(id) : { src: '', x: 50, y: 50, alt: '' });
const sImg = (id, attrs = '') => { const s = slot(id); return `<img src="${esc(s.src)}" alt="${esc(s.alt)}" style="object-position:${s.x}% ${s.y}%${s.fit === 'contain' ? ';object-fit:contain' : ''}" data-slot="${id}" ${attrs}>` };
const logoSrc = () => esc(slot('brand-0').src || 'img/logo.svg');
const im = (id, k = 1) => (id.startsWith('cx-') ? ((S.cust || []).find((p) => p.id === id)?.thumb || 'img/tee-black.webp') : `img/${id}-${k}.jpg`);
const rs = (n) => '₹' + n.toLocaleString('en-IN');
const off = (p) => (p.mrp ? Math.round((1 - p.price / p.mrp) * 100) : 0);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const I = (n, c = '') => `<svg class="ico ${c}"><use href="#i-${n}"/></svg>`;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------- state (kept in this browser only) ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('idp_' + k)) ?? d } catch { return d } };
const save = (k, v) => { try { localStorage.setItem('idp_' + k, JSON.stringify(v)) } catch {} };
const S = { bag: load('bag', []), wish: new Set(load('wish', [])), user: load('user', null), tab: 'all', sort: 'feat', size: '', order: null };
const persist = () => { save('bag', S.bag); save('wish', [...S.wish]); save('user', S.user) };
const bagCount = () => S.bag.reduce((a, l) => a + l.q, 0);
const bagTotal = () => S.bag.reduce((a, l) => a + byId(l.id).price * l.q, 0);
const priceOf = (pay) => { const sub = bagTotal(), n = bagCount(); const multi = n > 1 ? Math.round(sub * MULTI) : 0; const ship = pay === 'cod' ? COD_FEE : 0; const mrpSave = S.bag.reduce((a, l) => { const p = byId(l.id); return a + Math.max(0, (p.mrp || p.price) - p.price) * l.q }, 0); const base = sub - multi; const c = S.cpn && COUPONS[S.cpn]; const cpn = c && base >= c.min ? Math.min(c.max, c.t === 'pct' ? Math.round(base * c.v / 100) : c.v) : 0; const cr = S.useCr && S.user ? Math.min(points(), Math.max(0, base - cpn + ship)) : 0; return { sub, n, multi, cpn, cr, ship, total: base - cpn + ship - cr, save: mrpSave + multi + cpn + cr } };

function counts(bump) {
  $$('[data-c="bag"]').forEach((e) => { e.textContent = bagCount() || ''; if (bump === 'bag') { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump') } });
  $$('[data-c="wish"]').forEach((e) => { e.textContent = S.wish.size || ''; if (bump === 'wish') { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump') } });
}

/* ---------- shared pieces ---------- */
const card = (p, i = 0, eager = false) => `<article class="pc" data-r style="--i:${i % 8}">
  <div class="pc-m">
    <a class="pc-im" href="#p-${p.id}" data-pid="${p.id}" aria-label="${esc(p.name)}">
      <img src="${im(p.id)}" alt="${esc(p.name)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy" fetchpriority="low"'} decoding="async" width="720" height="864">
      <img class="alt" data-src="${im(p.id, 2)}" alt="" loading="lazy" decoding="async" width="720" height="864">
      ${p.mrp ? `<span class="off">-${off(p)}%</span>` : ''}
    </a>
    <button class="wish ${S.wish.has(p.id) ? 'on' : ''}" data-wish="${p.id}" aria-pressed="${S.wish.has(p.id)}" aria-label="Save ${esc(p.name)}">${I('heart')}</button>
    <button class="qadd" data-quick="${p.id}" aria-label="Quick add ${esc(p.name)}">${I('plus')}<span>Quick add</span></button>
  </div>
  <div class="pc-b"><span class="lab">${p.label}</span><a class="nm" href="#p-${p.id}">${esc(p.name)}</a>${cardRt(p)}
  <div class="pr"><b>${rs(p.price)}</b>${p.mrp ? `<s>${rs(p.mrp)}</s><em>Save ${rs(p.mrp - p.price)}</em>` : ''}</div></div>
</article>`;
const sh = (chip, title, sub, right = '') => `<div class="sh" data-o><div><span class="chip"><i></i>${chip}</span><h2 class="d wipe">${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;
const empty = (icon, title, text, cta, href) => `<div class="empty"><div class="orb">${I(icon)}</div><h2 class="d">${title}</h2><p>${text}</p><a class="btn p" href="${href}">${cta} ${I('arrow', 'ar')}</a></div>`;
const crumb = (...xs) => `<nav class="crumb" aria-label="Breadcrumb"><a href="#home">Home</a>${xs.map((x) => `<span aria-hidden="true">/</span>${x}`).join('')}</nav>`;

/* ---------- pages ---------- */
const HERO = [
  { id: 'blue', k: 4, tag: 'DROP 01 · ACID WASH', name: 'Blue Acid Wash' },
  { id: 'bsolid', k: 4, tag: 'DROP 02 · SOLID OVERSIZED', name: 'Black Solid' },
  { id: 'green', k: 4, tag: 'DROP 03 · ACID WASH', name: 'Green Acid Wash' },
  { id: 'mustard', k: 4, tag: 'DROP 04 · SOLID OVERSIZED', name: 'Mustard Solid' }
];
const TRUST = [['FREE DELIVERY', 'On all prepaid orders'], ['7-DAY RETURNS', 'Hassle-free exchange'], ['4.9 / 5 RATING', 'From 2,000+ reviews'], ['SECURE PAYMENTS', 'Razorpay & COD'], ['PREMIUM QUALITY', '100% cotton fabric']];

function home() {
  const tabs = [['all', 'All'], ['acid', 'Acid Wash'], ['solid', 'Solid'], ['custom', 'Custom']];
  const best = P.filter((p) => p.best).sort((a, b) => a.best - b.best);
  const mq = TRUST.map(([a, b]) => `<div><span class="d">${a}</span><small>${b}</small>${I('star')}</div>`).join('');
  return `
<section class="hero" id="hero">
  <div class="spot"></div>
  <div class="blob" style="width:480px;height:480px;left:-180px;top:-80px;background:rgba(249,115,22,.35)"></div>
  <div class="blob" style="width:420px;height:420px;right:-160px;bottom:-60px;background:rgba(245,158,11,.22);animation-delay:-7s"></div>
  <div class="w">
    <div style="position:relative;order:2">
      <div style="display:flex;flex-wrap:wrap;gap:8px" class="fade-up"><span class="chip"><i></i>NEW ARRIVAL</span><span class="chip" style="color:var(--ink);border-color:var(--ln2);background:none"><span style="color:#fbbf24">★★★★★</span> 4.9 · 2,000+ reviews</span></div>
      <h1 class="d h1 h1x"><span class="ln"><span>DISCOVER</span></span><span class="ln"><span class="hol">THE LATEST</span></span><span class="ln"><span class="grad">TRENDS</span></span></h1>
      <p class="hp fade-up">Premium oversized tees crafted for comfort and designed for impact. Drop-worthy fits, printed in India, delivered fast.</p>
      <div class="cta fade-up"><a class="btn p mag" href="#shop">Shop the drop ${I('arrow', 'ar')}</a><a class="btn o mag" href="#ai">Design your own</a></div>
      <div class="stats stx fade-up"><div><b><span data-count="10">0</span>K+</b><span>Happy customers</span></div><div><b><span data-count="50">0</span>+</b><span>Designs</span></div><div><b>4.9<span style="color:#fbbf24">★</span></b><span>Average rating</span></div></div>
    </div>
    <div style="position:relative;order:1">
      <div class="rack" id="rack" aria-roledescription="carousel" aria-label="New drops">
        ${HERO.map((h, i) => { const p = byId(h.id); return `<a class="rk" href="#p-${p.id}" data-p="${i}" aria-label="${esc(p.name)}"><span class="rk-c">${sImg('home-hero-' + i, `${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" draggable="false"`)}<i class="glr" aria-hidden="true"></i><div class="cap"><div><small>${h.tag}</small><div class="d">${h.name}</div></div><span class="tag">${rs(p.price)}</span></div><div class="rbar"><i></i></div></span></a>` }).join('')}
        <div class="rctl"><button class="ib" data-rk="-1" aria-label="Previous drop">${I('left')}</button><div class="dots">${HERO.map((_, i) => `<button data-rd="${i}" aria-label="Show drop ${i + 1}" class="${i ? '' : 'on'}"><i></i></button>`).join('')}</div><button class="ib" data-rk="1" aria-label="Next drop">${I('right')}</button></div>
      </div>
      <div class="chipr"><div class="chipf c1"><span class="ic">${I('truck')}</span><div><b>Free delivery</b><span>Prepaid orders</span></div></div>
      <div class="chipf c2"><span class="ic">${I('swap')}</span><div><b>7-day returns</b><span>Easy exchange</span></div></div></div>
    </div>
  </div>
</section>
<div class="mqw"><div class="mqb rag" aria-label="Why shop with us"><div class="mq" id="mq">${mq}${mq}</div></div></div>

<section class="band w">
  ${sh('SHOP BY STYLE', 'FIND YOUR FIT', 'Three signature lines. Pick your vibe.')}
  <div class="cats">
    ${[['acid', 'green-1', 'Vintage vibes, modern cut'], ['solid', 'mustard-2', 'Clean colours, heavy feel'], ['custom', 'kaalam-1', 'Statement graphics']].map(([c, img, t], i) => `<a class="ct" data-r style="--i:${i}" href="#shop-${c}">${sImg('home-style-' + i, 'loading="lazy" decoding="async"')}<div><div><span class="d">${CATS[c]}</span><small>${t} · ${P.filter((p) => p.cat === c).length} styles</small></div><span class="go">${I('arrow')}</span></div></a>`).join('')}
  </div>
</section>

<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">
  ${sh('NEW ARRIVALS', 'LATEST UPDATES', 'Fresh drops stitched with streetwear energy.', `<div class="seg" id="tabs" role="tablist" aria-label="Filter new arrivals"><span class="pill"></span>${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${S.tab === k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`)}
  <div class="grid" id="latest"></div>
  <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:28px;padding-top:20px;border-top:1px solid var(--ln)"><span class="mut" id="shown"></span><a class="more" href="#shop">Explore the full collection ${I('arrow')}</a></div>
</section>

<section class="w rsec" style="padding-bottom:clamp(56px,8vw,112px)">
  ${sh('TRENDING NOW', 'BEST SELLERS', 'Fan favourites that move fast. Swipe the rack.', rnav('best sellers'))}
  <div class="rail" id="rail" tabindex="0" aria-label="Best sellers">${best.map((p, i) => card(p, i).replace('<div class="pc-m">', `<div class="pc-m"><span class="rk-n">0${i + 1}</span>`)).join('')}</div>
</section>
${homeExtras()}

<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">
  <div class="panel" data-r>
    <div class="blob" style="width:360px;height:360px;right:-120px;top:-140px;background:rgba(249,115,22,.3)"></div>
    <div style="position:relative">
      <span class="chip"><i></i>AI DESIGNER</span>
      <h2 class="d">TYPE IT. <span class="grad">WEAR IT.</span></h2>
      <p>Describe any design in words and our AI turns it into print-ready art on a premium tee in seconds. From <b style="color:var(--or2)">₹699</b>.</p>
      <div class="prompt" aria-label="Example prompt"><span style="color:var(--or)">›</span><span id="typed"></span><i></i></div>
      <div class="cta"><a class="btn p mag" href="#ai">Try the AI Designer ${I('arrow', 'ar')}</a><a class="btn o" href="#ai">Upload your own</a></div>
    </div>
    <div class="gen">
      <div class="shim"><div class="gst"><span class="gsp">${I('spark')}</span><b>Generating art</b><small>Print-ready file</small><i class="gbar"><i></i></i></div></div>
      <div class="mat">${sImg('home-ai-0', 'loading="lazy" decoding="async"')}</div>
      <div class="steps"><div><b>STEP 1</b>Describe your idea</div><div><b>STEP 2</b>AI makes the art</div><div><b>STEP 3</b>We print and ship</div></div>
    </div>
  </div>
</section>

<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">
  <div class="panel" data-r>
    <div style="position:relative">
      <span class="chip"><i></i>REWARDS PROGRAM</span>
      <h2 class="d">EARN CREDITS,<br>SHOP FOR FREE</h2>
      <p>Every order earns you <b style="color:var(--or2)">Ink Dapper Credit Points</b>. Redeem them on your next purchase — the more you shop, the more you save.</p>
      <div class="cta"><a class="btn p mag" href="#account">View my credits ${I('arrow', 'ar')}</a><a class="btn o" href="#shop">Shop &amp; earn</a></div>
    </div>
    <div style="display:grid;gap:12px">
      <div class="perk" data-r style="--i:1"><span class="n">+5</span><div><b>5 points on every tee</b><span>Credited automatically after every order</span></div></div>
      <div class="perk" data-r style="--i:2"><span class="n">₹</span><div><b>Redeem anytime</b><span>Use credits as a discount at checkout</span></div></div>
      <div class="perk" data-r style="--i:3"><span class="n">+</span><div><b>Bonus on referrals</b><span>Refer a friend, both of you earn extra credits</span></div></div>
    </div>
  </div>
</section>

<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">
  ${sh('OUR COMMITMENT', 'WHY INK DAPPER?', 'Everything we do is designed around you.')}
  <div class="why">
    ${[['swap', 'FREE', 'Easy exchange policy', 'Hassle-free exchanges with no questions asked. Not happy? We’ll make it right.'], ['undo', '7 DAYS', '7-day return policy', 'Full refund guarantee within 7 days. Shop knowing we have your back.'], ['head', '24/7', 'Customer support', 'Round-the-clock support whenever you need us. Our team is ready to help.']].map(([ic, big, h, t], i) => `<div class="wc" data-r style="--i:${i}"><div><div class="top"><span class="ic">${I(ic)}</span><span class="big">${big}</span></div><h3>${h}</h3><p>${t}</p></div></div>`).join('')}
  </div>
</section>

<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">
  <div class="nl" data-r>
    <div><span class="chip"><i></i>EXCLUSIVE OFFER</span><h2 class="d" style="font-size:clamp(52px,9vw,84px);margin:12px 0 10px">STAY IN THE <span class="grad">LOOP</span></h2><p class="mut" style="margin:0;max-width:440px">Join 10,000+ Ink Dapper fans and unlock member-only perks, early access to new drops and your welcome discount.</p></div>
    <div class="nlbox" id="nlbox">${nlForm()}</div>
  </div>
</section>

<section class="w" style="padding-bottom:clamp(40px,6vw,72px)">
  <div class="store2" data-r>
    <a class="smap" href="https://maps.google.com/?q=Ink+Dapper+Vettuvanam+Vellore" aria-label="Open Ink Dapper store in Google Maps"><span class="sgrid"></span><span class="sroad r1"></span><span class="sroad r2"></span><span class="sroad r3"></span><span class="spin">${I('pin')}</span><span class="slab">Ink Dapper Store</span></a>
    <div class="sinfo">
      <span class="chip"><i></i>FIND US</span>
      <h2 class="d">VISIT OUR STORE</h2>
      <p class="mut">Feel the fabric, see the designs and find your perfect fit in person.</p>
      <span class="opn" data-open></span>
      <div class="srow">${I('pin')}<div><b>1D, Bazaar Street, Vettuvanam</b><span>Vellore 635809, Tamil Nadu</span></div></div>
      <div class="srow">${I('clock')}<div><b>Mon – Sat · 10 AM – 8 PM</b><span>Sunday · 11 AM – 6 PM</span></div></div>
      <div class="cta"><a class="btn p" href="https://maps.google.com/?q=Ink+Dapper+Vettuvanam+Vellore">Get directions ${I('arrow', 'ar')}</a><a class="btn o" href="tel:+919994005696">${I('phone')} Call store</a></div>
    </div>
  </div>
</section>`;
}
const WCODE = 'WELCOME20';
const nlDone = (email, pop) => `<div class="nld"><svg class="chk" width="56" height="56" viewBox="0 0 32 32" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="16" r="14" stroke="rgba(74,222,128,.3)"/><path d="m9 16.5 4.5 4.5L23 11.5"/></svg><div class="nld-t"><div class="d">YOU’RE IN!</div><div class="mut">Here’s your welcome code${email ? ` · subscribed as <b>${esc(email)}</b>` : ''}</div></div></div><div class="cdt"><span class="cdt-l">${I('gift')}<code>${WCODE}</code></span><button type="button" class="cdt-b" data-cpy="${WCODE}">${I('copy')}<span>Copy</span></button></div><p class="note" style="margin:10px 0 0">20% off above ₹500 · up to ₹200 · tap it in at checkout under Offers.${pop ? '' : ' Preview: nothing is sent from here.'}</p>${pop ? `<a class="btn p" href="#shop" data-ofrx style="width:100%;margin-top:16px">Shop the drop${I('arrow')}</a>` : ''}`;
const nlSub = (email) => { save('nl', email); save('ofr', 1); const b = $('#nlbox'); if (b) b.innerHTML = nlDone(email) };
const nlForm = () => load('nl', '') ? nlDone(load('nl', '')) : `<form id="nlf" novalidate><div style="display:flex;align-items:center;gap:14px;margin-bottom:16px"><span class="d grad" style="font-size:64px;line-height:.9;flex:none">20%</span><div><b>Off your first order</b><div class="mut" style="font-size:14px">On orders above ₹500 · up to ₹200 off</div></div></div><div class="fld"><label for="nle">Email address</label><div class="nlf"><input class="inp" id="nle" type="email" placeholder="you@example.com" autocomplete="email"><button class="btn p" type="submit">Get my 20% off</button></div><div class="err" id="nlerr"></div></div><p class="note" style="margin:12px 0 0">No spam. Unsubscribe anytime.</p></form>`;

function latest() {
  const items = (S.tab === 'all' ? P.slice(0, 8) : P.filter((p) => p.cat === S.tab));
  $('#latest').innerHTML = items.map(card).join('');
  $('#shown').innerHTML = `Showing <b style="color:var(--ink)">${items.length}</b> of <b style="color:var(--or2)">${P.length}</b> styles`;
  $$('#tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === S.tab); b.setAttribute('aria-selected', b.dataset.tab === S.tab) });
  pill($('#tabs'));
  reveal();
}

const SORTS = [['feat', 'Featured'], ['lo', 'Price: low to high'], ['hi', 'Price: high to low'], ['off', 'Biggest savings']];
const PRICES = [['all', 'Any price', () => true], ['u450', 'Under ₹450', (p) => p.price < 450], ['mid', '₹450 – ₹550', (p) => p.price >= 450 && p.price <= 550], ['o550', 'Above ₹550', (p) => p.price > 550]];
S.q = ''; S.price = 'all'; S.sale = false; S.clr = []; S.gen = 'all'; S.cols = load('cols', 0);
const fcount = () => (S.price !== 'all' ? 1 : 0) + (S.sale ? 1 : 0) + (S.sort !== 'feat' ? 1 : 0) + S.clr.length + (S.gen !== 'all' ? 1 : 0);
function shop(cat) {
  S.tab = cat || 'all'; S.q = '';
  const n = (k) => (k === 'all' ? P.length : P.filter((p) => p.cat === k).length);
  return `<section class="w ph sp-h">${crumb(`<span id="scrumb">${cat ? CATS[cat] : 'Collection'}</span>`)}<div class="sp-top"><h1 class="d" id="stitle">${cat ? CATS[cat].toUpperCase() : 'THE COLLECTION'}</h1><p class="sp-sub"><span class="sp-live"><i></i>In stock</span><span id="scount"></span></p></div></section>
  <div class="w"><div class="sp-bar" id="tbar">
    <div class="seg sp-cats" id="ctabs" role="group" aria-label="Category"><span class="pill"></span>${[['all', 'All'], ...Object.entries(CATS)].map(([k, l]) => `<button data-cat="${k}" class="${S.tab === k ? 'on' : ''}" aria-pressed="${S.tab === k}">${l}<sup>${n(k)}</sup></button>`).join('')}</div>
    <div class="sp-tools">
      <label class="sp-find">${I('search')}<input id="shq" type="search" placeholder="Search styles" aria-label="Search styles" autocomplete="off" enterkeyhint="search"><button type="button" class="sp-clr" id="shqx" aria-label="Clear search" hidden>${I('x')}</button></label>
      <div class="sp-dd" id="sortDD"><button class="sp-btn" id="sortBtn" aria-haspopup="true" aria-expanded="false" aria-label="Sort">${I('sort')}<span class="sp-tl" id="sortL">Featured</span>${I('down', 'cv')}</button><div class="sp-pop" role="menu">${SORTS.map(([k, l]) => `<button role="menuitemradio" data-sort="${k}">${l}${I('check')}</button>`).join('')}</div></div>
      <button class="sp-btn" id="openFilter" aria-label="Filters">${I('filter')}<span class="sp-tl">Filter</span><b class="sp-fc" id="fcnt" hidden></b></button>
      <div class="sp-dens" role="group" aria-label="Card size"><button data-cols="1" aria-label="Bigger cards">${I('c2')}</button><button data-cols="0" aria-label="More per row">${I('c4')}</button></div>
    </div>
  </div>
  <div class="sp-act" id="achips"></div>
  <div class="sg-list" id="sgrid"></div><div class="sg-foot" id="sgfoot" hidden><div class="grid sgf-sk" aria-hidden="true"></div><div class="sgf-b"><span class="sgf-t" aria-live="polite"></span><span class="sgf-p"><i></i></span></div><span id="sgsent"></span></div></div><div class="sg-sp" style="height:clamp(40px,6vw,80px)"></div>`;
}
function shopRes(o = S) {
  const q = (o.q || '').trim().toLowerCase(), pf = PRICES.find((x) => x[0] === o.price)[2];
  let xs = P.filter((p) => (o.tab === 'all' || p.cat === o.tab) && pf(p) && (!o.sale || p.mrp > p.price) && (!o.clr || !o.clr.length || o.clr.includes(colOf(p))) && (!o.gen || o.gen === 'all' || !p.g || p.g === 'unisex' || p.g === o.gen) && (!q || `${p.name} ${p.label} ${CATS[p.cat]}`.toLowerCase().includes(q)));
  if (o.sort === 'lo') xs = xs.slice().sort((a, b) => a.price - b.price);
  if (o.sort === 'hi') xs = xs.slice().sort((a, b) => b.price - a.price);
  if (o.sort === 'off') xs = xs.slice().sort((a, b) => off(b) - off(a));
  return xs;
}
function shopGrid() {
  const g = $('#sgrid'); if (!g) return;
  const xs = shopRes();
  g.classList.toggle('big', S.cols === 1);
  const keep = RESTORING ? (+sessionStorage.getItem(sgKey()) || 0) : 0;
  if (vzIO) vzIO.disconnect();
  SGR = { xs, n: 0 };
  g.innerHTML = xs.length ? '' : `<div class="empty" style="grid-column:1/-1"><div class="orb">${I('search')}</div><h2 class="d">NOTHING HERE</h2><p>${S.q ? `No styles match “${esc(S.q)}”.` : 'No styles match these filters.'}</p><button class="btn p" data-fclear>Clear filters</button></div>`;
  if (xs.length) sgMore(Math.max(PAGE(), keep), keep > PAGE()); else sgFoot();
  $('#scount').textContent = `${xs.length.toLocaleString('en-IN')} ${xs.length === 1 ? 'style' : 'styles'} · Sizes S – XXL`;
  $('#stitle').textContent = S.tab === 'all' ? 'THE COLLECTION' : CATS[S.tab].toUpperCase();
  $('#scrumb').textContent = S.tab === 'all' ? 'Collection' : CATS[S.tab];
  $('#sortL').textContent = SORTS.find((s) => s[0] === S.sort)[1];
  $$('[data-sort]').forEach((b) => { b.classList.toggle('on', b.dataset.sort === S.sort); b.setAttribute('aria-checked', b.dataset.sort === S.sort) });
  $$('#ctabs [data-cat]').forEach((b) => { b.classList.toggle('on', b.dataset.cat === S.tab); b.setAttribute('aria-pressed', b.dataset.cat === S.tab) });
  pill($('#ctabs'));
  $$('[data-cols]').forEach((b) => { b.classList.toggle('on', +b.dataset.cols === S.cols); b.setAttribute('aria-pressed', +b.dataset.cols === S.cols) });
  const f = fcount(), fc = $('#fcnt'); fc.hidden = !f; fc.textContent = f;
  const ch = [];
  if (S.q.trim()) ch.push(['q', `“${esc(S.q.trim())}”`]);
  if (S.price !== 'all') ch.push(['price', PRICES.find((x) => x[0] === S.price)[1]]);
  if (S.sale) ch.push(['sale', 'On sale']);
  S.clr.forEach((c) => ch.push(['clr:' + c, `<i class="sw" style="background:${COLHEX[c]}"></i>${c}`]));
  if (S.gen !== 'all') ch.push(['gen', S.gen === 'men' ? 'Men' : 'Women']);
  if (S.sort !== 'feat') ch.push(['sort', SORTS.find((s) => s[0] === S.sort)[1]]);
  const a = $('#achips'); a.innerHTML = ch.length ? ch.map(([k, l]) => `<button class="sp-ch" data-unf="${k}" aria-label="Remove ${l.replace(/<[^>]+>/g, '')}">${l}${I('x')}</button>`).join('') + `<button class="sp-chx" data-fclear>Clear all</button>` : ''; a.classList.toggle('on', !!ch.length);
  const want = S.tab === 'all' ? '#shop' : '#shop-' + S.tab;
  if (location.hash !== want) { history.replaceState(null, '', want); cur = want.slice(1) }
  reveal();
}
function shopWire() {
  const sq = $('#shq'), x = $('#shqx'); let t;
  sq.addEventListener('input', () => { x.hidden = !sq.value; clearTimeout(t); t = setTimeout(() => { S.q = sq.value; shopGrid() }, 140) });
  sq.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sq.value) { e.stopPropagation(); x.click() } });
  x.addEventListener('click', () => { sq.value = ''; x.hidden = true; S.q = ''; shopGrid(); sq.focus() });
  const dd = $('#sortDD'), sb = $('#sortBtn');
  const tog = (o) => { dd.classList.toggle('on', o); sb.setAttribute('aria-expanded', o) };
  sb.addEventListener('click', (e) => { e.stopPropagation(); tog(!dd.classList.contains('on')) });
  dd.addEventListener('click', (e) => { const b = e.target.closest('[data-sort]'); if (!b) return; S.sort = b.dataset.sort; tog(false); shopGrid() });
  dd.addEventListener('keydown', (e) => { if (e.key === 'Escape') { tog(false); sb.focus() } });
  $$('[data-cols]').forEach((b) => b.addEventListener('click', () => { S.cols = +b.dataset.cols; save('cols', S.cols); shopGrid() }));
  $('#achips').addEventListener('click', (e) => { const b = e.target.closest('[data-unf]'); if (!b) return; const k = b.dataset.unf; if (k === 'q') { S.q = ''; sq.value = ''; x.hidden = true } if (k === 'price') S.price = 'all'; if (k === 'sale') S.sale = false; if (k === 'sort') S.sort = 'feat'; if (k.startsWith('clr:')) S.clr = S.clr.filter((c) => c !== k.slice(4)); if (k === 'gen') S.gen = 'all'; shopGrid() });
  const bar = $('#tbar'); new IntersectionObserver(([en]) => bar.classList.toggle('stuck', en.intersectionRatio < 1), { rootMargin: `-${parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hh')) + 1 || 73}px 0px 0px 0px`, threshold: [1] }).observe(bar);
}
document.addEventListener('click', (e) => {
  const dd = $('#sortDD'); if (dd && !dd.contains(e.target)) { dd.classList.remove('on'); $('#sortBtn')?.setAttribute('aria-expanded', false) }
  if (e.target.closest('[data-fclear]')) { S.q = ''; S.price = 'all'; S.sale = false; S.clr = []; S.gen = 'all'; S.sort = 'feat'; S.tab = cur.startsWith('shop-') ? S.tab : 'all'; const sq = $('#shq'); if (sq) { sq.value = ''; $('#shqx').hidden = true } shopGrid() }
});

const rnav = (lbl = 'items') => `<div class="rnav"><div class="rprog"><i></i></div><button class="ib rb" data-rail="-1" aria-label="Previous ${lbl}">${I('left')}</button><button class="ib rb" data-rail="1" aria-label="Next ${lbl}">${I('right')}</button></div>`;
function product(id) {
  if (id.startsWith('cx-')) return `<section class="w">${empty('sparkle', 'YOUR CUSTOM DESIGN', 'Custom designs live in your bag. Open the studio any time to make another one.', 'Open AI Designer', '#ai')}</section>`;
  const p = byId(id);
  if (!p) return empty('search', 'NOT FOUND', 'This product may have sold out.', 'Back to collection', '#shop');
  const imgs = Array.from({ length: p.n }, (_, i) => im(p.id, i + 1));
  const rel = P.filter((x) => x.cat === p.cat && x.id !== p.id).concat(P.filter((x) => x.cat !== p.cat)).slice(0, 8);
  const sw = sibs(p), seen = S.seen.filter((x) => x !== p.id).map(byId).filter(Boolean);
  return `<section class="w">${crumb(`<a href="#shop-${p.cat}">${CATS[p.cat]}</a>`, `<span>${esc(p.name)}</span>`)}
  <div class="pdp">
    <div class="gal" id="gal">
      <div class="thumbs" id="thumbs" role="tablist" aria-label="Photos">${imgs.map((s, i) => `<button class="${i ? '' : 'on'}" data-th="${i}" role="tab" aria-selected="${!i}" aria-label="Show photo ${i + 1}"><img src="${s}" alt="" loading="lazy"></button>`).join('')}</div>
      <div class="gview">
        <div class="gmain" id="gmain" tabindex="0" aria-label="Product photos, use arrow keys to browse">${imgs.map((s, i) => `<figure data-i="${i}"><img src="${s}" alt="${esc(p.name)} — photo ${i + 1}" ${i ? 'loading="lazy"' : ''} decoding="async" ${i ? '' : 'id="pimg"'}></figure>`).join('')}</div>
        <button class="garw prev" data-g="-1" aria-label="Previous photo">${I('left')}</button>
        <button class="garw next" data-g="1" aria-label="Next photo">${I('right')}</button>
        <div class="gtop"><span class="gcount" id="gcount">1 / ${imgs.length}</span>${p.mrp ? `<span class="goff">-${off(p)}%</span>` : ''}</div>
        <button class="gfull" id="gfull" aria-label="View photos full screen">${I('expand')}</button><button class="gshare" id="gshare" aria-label="Share this tee">${I('share')}</button>
        <div class="gdots" id="gdots">${imgs.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
      </div>
    </div>
    <div class="info">
      <span class="lab">${p.label}</span>
      <h1 class="d">${esc(p.name)}</h1>${(() => { const r = rStats(revOf(p.id)); return r.n ? `<button class="pdp-rt" data-jump="reviews">${stars(r.avg)}<b>${r.avg.toFixed(1)}</b><span>${r.n} ${r.n === 1 ? 'review' : 'reviews'}</span></button>` : `<button class="pdp-rt none" data-jump="reviews">${I('star')}<span>No reviews yet · be the first</span></button>` })()}
      <div class="price"><b>${rs(p.price)}</b>${p.mrp ? `<s>${rs(p.mrp)}</s><span class="save">You save ${rs(p.mrp - p.price)} (${off(p)}%)</span>` : ''}</div>
      <p class="tax">Inclusive of all taxes</p>${p.stock != null && p.stock <= 10 ? `<p class="lowst">${I('bolt')} Only ${p.stock} left in stock</p>` : ''}
      ${sw.length > 1 ? `<div class="opt"><h3>Colour <span>${esc(cname(p))}</span></h3><div class="sws" role="list">${sw.map((x) => `<a role="listitem" href="#p-${x.id}" class="csw ${x.id === p.id ? 'on' : ''}" aria-label="${esc(cname(x))}${x.id === p.id ? ' (selected)' : ''}" ${x.id === p.id ? 'aria-current="page"' : ''}><img src="${im(x.id)}" alt="" loading="lazy"><i style="--c:${HEX[x.id]}"></i></a>`).join('')}</div></div>` : ''}
      <div class="opt"><h3>Select size <span id="szl">Pick one</span></h3><div class="sizes" id="sizes" role="radiogroup" aria-label="Size">${SIZES.map((s) => `<button class="sz" role="radio" aria-checked="false" data-sz="${s}">${s}</button>`).join('')}</div><div class="fitn">${I('shirt')}<span>Oversized fit — take your usual size.</span><button type="button" class="sgl" id="sgOpen">Size guide</button></div></div>
      <div class="opt"><h3>Quantity</h3><div class="qty"><button data-q="-1" aria-label="Decrease quantity">−</button><output id="qv">1</output><button data-q="1" aria-label="Increase quantity">+</button></div></div>
      <div class="buy"><button class="btn p" id="addBag" data-id="${p.id}">${I('bag')} Add to bag</button><button class="btn o" id="buyNow">Buy now ${I('arrow', 'ar')}</button><button class="ib wish ${S.wish.has(p.id) ? 'on' : ''}" style="position:static;width:52px;height:50px;border-radius:14px" data-wish="${p.id}" aria-pressed="${S.wish.has(p.id)}" aria-label="Save to wishlist">${I('heart')}</button></div>
      <div class="offers"><h3>Offers for you</h3>
        <div class="combo"><div class="of"><span class="ofi">7%</span><div><b>Combo deals</b><small>Buy 2 or more, save 7% on your whole bag</small></div></div><div class="cbs">${[2, 3].map((n) => `<button type="button" data-combo="${n}"><b>Add ${n}</b><span>${rs(Math.round(p.price * n * (1 - MULTI)))}</span><s>${rs(p.price * n)}</s></button>`).join('')}</div></div>
        <div class="of"><span class="ofi">${I('truck')}</span><div><b>Free delivery on prepaid orders</b><small>UPI, cards &amp; netbanking · COD ₹${COD_FEE}</small></div></div>
        <div class="of"><span class="ofi">+${PTS}</span><div><b>Earn ${PTS} credit points</b><small>Redeem them on your next order</small></div></div>
      </div>
      <div class="dlv"><h3>${I('pin')} Check delivery</h3><form id="pinF" class="pinf" novalidate><input class="inp" id="pin" inputmode="numeric" maxlength="6" autocomplete="postal-code" placeholder="Enter PIN code" aria-label="PIN code" value="${esc(S.pin || '')}"><button class="btn o" type="submit">Check</button></form><div id="pinR" class="pinr" aria-live="polite"></div></div>
      <div class="perks"><div>${I('undo')}7-day easy returns</div><div>${I('lock')}Secure Razorpay checkout</div></div>
      <div class="acc">
        <details open><summary>Product details ${I('plus')}</summary><div class="ac"><div class="feats">${[['Design', { acid: 'Acid wash, hand-finished', solid: 'Solid colour', custom: 'Graphic print' }[p.cat] || 'Graphic print'], ['Fit', 'Oversized, drop shoulder'], ['Neck', 'Round neck'], ['Material', '100% cotton'], ['Sleeve', 'Half sleeve'], ['Occasion', 'Casual · street']].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div><ul><li>${p.fit}</li><li>Premium 100% cotton fabric</li><li>Designed and printed in India</li></ul></div></details>
        <details><summary>Shipping &amp; returns ${I('plus')}</summary><div class="ac">Free delivery on all prepaid orders (COD ₹${COD_FEE}). Orders ship in 2–3 business days and arrive in 5–7 business days. Exchanges are hassle-free, and you can return within 7 days for a full refund.</div></details>
        <details><summary>Care ${I('plus')}</summary><div class="ac">Wash inside out in cold water with similar colours. Do not iron on the print.</div></details>
      </div>
    </div>
  </div>
  ${pdpReviews(p)}<div class="rsec pdp-rel">${sh('FREQUENTLY BOUGHT TOGETHER', 'COMPLETE THE LOOK', '', rnav('styles'))}<div class="rail" tabindex="0" aria-label="Complete the look">${rel.map(card).join('')}</div></div>
  ${seen.length ? `<div class="rsec pdp-rel">${sh('PICK UP WHERE YOU LEFT OFF', 'RECENTLY VIEWED', '', rnav('recently viewed'))}<div class="rail" tabindex="0" aria-label="Recently viewed">${seen.map(card).join('')}</div></div>` : ''}
  </section>
  <div class="sticky" id="sticky"><div><b>${rs(p.price)}</b><small id="stsz">Select a size</small></div><button class="btn p" id="addBag2">${I('bag')} Add to bag</button></div>`;
}
function lbox(srcs, i, name) {
  const el = document.createElement('div'); el.className = 'lbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', name + ' photos');
  el.innerHTML = `<div class="lb-top"><span class="lb-c"></span><button class="ib lb-x" aria-label="Close">${I('x')}</button></div><div class="lb-stage"><img alt=""></div><button class="garw prev" aria-label="Previous photo">${I('left')}</button><button class="garw next" aria-label="Next photo">${I('right')}</button><div class="lb-th">${srcs.map((s, k) => `<button data-k="${k}" aria-label="Photo ${k + 1}"><img src="${s}" alt=""></button>`).join('')}</div>`;
  document.body.appendChild(el);
  const img = el.querySelector('.lb-stage img'), back = document.activeElement;
  const show = (k) => { i = (k + srcs.length) % srcs.length; img.src = srcs[i]; img.alt = `${name} — photo ${i + 1}`; el.querySelector('.lb-c').textContent = `${i + 1} / ${srcs.length}`; $$('.lb-th button', el).forEach((b, n) => b.classList.toggle('on', n === i)) };
  const close = () => { el.classList.remove('on'); removeEventListener('keydown', key, true); setTimeout(() => el.remove(), 350); back?.focus?.() };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1) };
  el.addEventListener('click', (e) => { const t = e.target; if (t.closest('.lb-x') || t.classList.contains('lb-stage')) close(); else if (t.closest('.prev')) show(i - 1); else if (t.closest('.next')) show(i + 1); else if (t.closest('[data-k]')) show(+t.closest('[data-k]').dataset.k) });
  let x0 = null; el.addEventListener('pointerdown', (e) => (x0 = e.clientX)); el.addEventListener('pointerup', (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)) });
  addEventListener('keydown', key, true); show(i); requestAnimationFrame(() => el.classList.add('on')); el.querySelector('.lb-x').focus();
}

function bagLines(compact) {
  return S.bag.map((l, i) => { const p = byId(l.id); return `<div class="line" style="animation-delay:${i * 60}ms"><a href="#p-${p.id}"><img src="${im(p.id)}" alt="" loading="lazy"></a><div><div class="t"><a href="#p-${p.id}">${esc(p.name)}</a><b>${rs(p.price * l.q)}</b></div><div class="m">${compact ? `Size ${l.s} · Qty ${l.q}` : `<label class="lsz"><span>Size</span><select data-ls="${i}" aria-label="Size for ${esc(p.name)}">${SIZES.map((z) => `<option ${z === l.s ? 'selected' : ''}>${z}</option>`).join('')}</select>${I('down')}</label><span>${rs(p.price)} each</span>`}${p.id.startsWith('cx-') ? `<span class="ctag">${I('sparkle')}Custom design</span>` : ''}</div>${compact ? '' : `<div class="a"><div class="qty"><button data-lq="${i}" data-d="-1" aria-label="Decrease">−</button><output>${l.q}</output><button data-lq="${i}" data-d="1" aria-label="Increase">+</button></div><button class="rm" data-rm="${i}">Remove</button></div>`}</div></div>` }).join('');
}
const meter = () => { const x = priceOf(); return `<div class="meter">${x.n < 2 ? `Add <b>1 more tee</b> and get <b>7% off</b> your whole bag` : `<b style="color:var(--ok)">Multi-buy unlocked</b> — you save <b>${rs(x.multi)}</b> (7% off)`}<div><i style="width:${x.n < 2 ? 50 : 100}%"></i></div></div>` };
const payRow = () => `<div class="payrow"><div class="payh">${I('shield')}<b>100% secure checkout</b><span>Powered by Razorpay</span></div><div class="paybs">${['UPI', 'Cards', 'Netbanking', 'Wallets', 'COD'].map((x) => `<span>${x}</span>`).join('')}</div></div>`;
const sumRows = (pay) => { const x = priceOf(pay); const ds = [['Multi-buy', '7%', x.multi], ['Coupon', S.cpn, x.cpn], ['Credit points', '', x.cr]].filter((r) => r[2]); return `<div class="r"><span>Subtotal<em>${x.n} ${x.n === 1 ? 'item' : 'items'}</em></span><b>${rs(x.sub)}</b></div>${ds.map(([l, c, v]) => `<div class="r disc"><span>${l}${c ? `<code>${esc(c)}</code>` : ''}</span><b>−${rs(v)}</b></div>`).join('')}<div class="r"><span>Delivery${pay === 'cod' ? '<em>COD</em>' : ''}</span><b>${pay === 'cod' ? rs(COD_FEE) : '<span class="free">Free</span>'}</b></div><div class="r tot"><span>Total<small>Incl. all taxes</small></span><span><b>${rs(x.total)}</b>${x.save ? `<small class="sv">${I('gift')}You save ${rs(x.save)}</small>` : ''}</span></div>` };
const summary = (cta) => `<div class="sum"><div class="d" style="font-size:34px">ORDER SUMMARY</div>${sumRows()}${cta}<p class="note" style="margin:0">Cash on delivery adds ₹${COD_FEE}.</p>${payRow()}</div>`;

function bag() {
  if (!S.bag.length) return `<section class="w">${empty('bag', 'YOUR BAG IS EMPTY', 'Looks like you haven’t added anything yet. The new drop is waiting.', 'Shop the drop', '#shop')}<div class="rsec" style="padding-bottom:64px">${sh('POPULAR RIGHT NOW', 'START WITH A BESTSELLER', '', rnav('bestsellers'))}<div class="rail" tabindex="0" aria-label="Bestsellers">${best().map(card).join('')}</div></div></section>`;
  return `<section class="w ph">${crumb('<span>Bag</span>')}<h1 class="d">YOUR BAG</h1>${stepper(1)}</section><section class="w" style="padding-bottom:64px"><div class="two"><div>${meter()}${bagLines()}</div>${summary(`<a class="btn p blk mag" href="#checkout">Checkout securely ${I('arrow', 'ar')}</a>`)}</div></section>`;
}

function checkout() {
  if (!S.bag.length) return bag();
  const u = S.user || {};
  return `<section class="w ph">${crumb('<a href="#bag">Bag</a>', '<span>Checkout</span>')}<h1 class="d">CHECKOUT</h1>${stepper(2)}</section>
  <section class="w" style="padding-bottom:64px"><form class="two" id="cof" novalidate>
    <div>
      <div class="box qfb"><div class="qfh"><h2 class="d">QUICK FILL</h2>${S.user ? '' : '<a class="more" href="#login">Sign in for saved addresses</a>'}</div><div class="qf">${S.addr.map((a, i) => `<button type="button" class="qfa" data-fa="${i}"><span class="mi">${I(a.type === 'Work' ? 'brief' : a.type === 'Home' ? 'home' : 'pin')}</span><div><b>${esc(a.type)}${a.def ? ' · Default' : ''}</b><span>${esc(a.l1)}, ${esc(a.city)} ${esc(a.pin)}</span></div></button>`).join('')}<button type="button" class="qfa" id="useLoc"><span class="mi">${I('nav')}</span><div><b>Use my location</b><span>Fills street, city, state &amp; PIN</span></div></button>${S.user && !S.addr.length ? `<a class="qfa" href="#account" data-pt="addresses"><span class="mi">${I('plus')}</span><div><b>Save an address</b><span>Reuse it next time</span></div></a>` : ''}</div></div>
      <div class="box"><h2 class="d">CONTACT</h2><div class="row2"><div class="fld"><label for="ce">Email</label><input class="inp" id="ce" type="email" autocomplete="email" value="${esc(u.email || '')}" required><div class="err"></div></div><div class="fld"><label for="cp">Mobile number</label><input class="inp" id="cp" type="tel" inputmode="numeric" autocomplete="tel" maxlength="10" required><div class="err"></div></div></div></div>
      <div class="box"><h2 class="d">DELIVERY ADDRESS</h2>
        <div class="fld"><label for="cn">Full name</label><input class="inp" id="cn" autocomplete="name" value="${esc(u.name || '')}" required><div class="err"></div></div>
        <div class="fld"><label for="ca">Address</label><input class="inp" id="ca" autocomplete="street-address" placeholder="House no, street, area" required><div class="err"></div></div>
        <div class="row2"><div class="fld"><label for="cc">City</label><input class="inp" id="cc" autocomplete="address-level2" required><div class="err"></div></div><div class="fld"><label for="cz">PIN code</label><input class="inp" id="cz" inputmode="numeric" autocomplete="postal-code" maxlength="6" required><div class="err"></div></div></div>
        <div class="fld"><label for="cs">State</label><input class="inp" id="cs" autocomplete="address-level1" value="Tamil Nadu" required><div class="err"></div></div>
        <div class="fld"><label for="cco">Country</label><input class="inp" id="cco" value="India" readonly aria-readonly="true"></div>
      </div>
      <div class="box"><h2 class="d">PAYMENT</h2><div class="pay">
        <label class="po"><input type="radio" name="pay" value="rzp" checked><span>${I('lock')}</span><div><b>UPI, cards &amp; netbanking</b><span>Pay securely with Razorpay</span></div></label>
        <label class="po"><input type="radio" name="pay" value="cod"><span>${I('cash')}</span><div><b>Cash on delivery</b><span>Pay when your order arrives</span></div></label>
      </div></div>
    </div>
    <div class="side"><div class="sum"><div class="d" style="font-size:34px">YOUR ORDER</div>${S.bag.map((l) => { const p = byId(l.id); return `<div class="mini"><img src="${im(p.id)}" alt="" loading="lazy"><div><b style="font-weight:600">${esc(p.name)}</b><br><span class="note">Size ${l.s} · Qty ${l.q}</span></div><b>${rs(p.price * l.q)}</b></div>` }).join('')}${coExtras()}<div id="coSum" style="margin-top:6px">${sumRows('rzp')}</div><button class="btn p blk" type="submit" id="coBtn">${I('lock')} Pay ${rs(priceOf('rzp').total)} securely</button><p class="note" style="margin:0">Preview only — no real order or payment is made here.</p></div></div>
  </form></section>`;
}

function done() {
  const o = S.order;
  if (!o) return home();
  return `<section class="w"><div class="done"><div class="orb"><svg class="chk" width="56" height="56" viewBox="0 0 32 32" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 16.5 4.5 4.5L23 11.5"/></svg></div><h1 class="d">ORDER PLACED!</h1><p class="mut">Thank you, ${esc(o.name)}. Order <b style="color:var(--ink)">${o.id}</b> for <b style="color:var(--ink)">${rs(o.total)}</b> is confirmed${o.pay === 'cod' ? ' — pay on delivery' : ''}. You earned <b style="color:var(--or2)">${(o.lines || 1) * PTS} credit points</b>.</p><div class="cta" style="justify-content:center;margin-top:22px"><a class="btn p" href="#orders">Track order ${I('arrow', 'ar')}</a><a class="btn o" href="#shop">Keep shopping</a></div><div class="donercpt">${receiptHTML({ id: o.id, items: o.items, date: o.date, pay: o.payl, pr: o.pr, cpn: o.cpn, addr: o.addr })}<div class="mua" style="justify-content:center"><button class="btn o" data-rcpt="${o.id}">${I('dl')} Download receipt (PDF)</button><a class="btn o" href="#order-${o.id}">${I('file')} Order details</a></div></div><p class="note" style="margin-top:18px">Preview flow — this order isn’t real.</p></div></section>`;
}

function wishlist() {
  const xs = P.filter((p) => S.wish.has(p.id));
  return `<section class="w ph">${crumb('<span>Wishlist</span>')}<h1 class="d">SAVED STYLES</h1><p class="mut" style="margin:0">${xs.length} saved</p></section><section class="w" style="padding-bottom:64px">${xs.length ? `<div class="grid">${xs.map(card).join('')}</div>` : empty('heart', 'NOTHING SAVED YET', 'Tap the heart on any tee to keep it here for later.', 'Find something you love', '#shop')}</section>`;
}

function about() {
  const vals = [['leaf', '100% cotton', 'Heavy, breathable cotton that keeps its shape wash after wash.'], ['printer', 'Printed in India', 'Designed in Vellore and printed in India, close to home.'], ['shirt', 'Cut oversized', 'A relaxed drop-shoulder fit that sits right and moves with you.'], ['sparkle', 'Made your way', 'Custom prints and the AI Designer turn your idea into a tee.']];
  const steps = [['pen', 'Design', 'Every graphic starts as an idea — ours, or yours through the AI Designer and Custom studio.'], ['printer', 'Print', 'Printed on premium 100% cotton in India, in the colours you pick.'], ['truck', 'Deliver', 'Shipped across India. Free shipping above ₹999, with cash on delivery.']];
  return `<section class="w ab-h">${crumb('<span>About</span>')}
  <div class="ab-top"><div data-o><span class="chip"><i></i>OUR STORY</span><h1 class="d">MADE TO BE <span class="grad">SEEN</span></h1></div><p class="ab-lead" data-o>Ink Dapper is a streetwear label from <b>Vellore, Tamil Nadu</b>. We make oversized tees, vintage acid wash and custom prints for people who like their clothes to say something.</p></div>
  <div class="ab-bento">
    <figure class="ab-b1" data-r>${sImg('about-story-0', 'loading="lazy"')}<figcaption><span>${I('pin')}Vellore, Tamil Nadu</span></figcaption></figure>
    <figure class="ab-b2" data-r style="--i:1">${sImg('about-story-1', 'loading="lazy"')}</figure>
    <div class="ab-st ab-b3" data-r style="--i:2"><b class="d">10K+</b><span>Happy customers</span></div>
    <div class="ab-st ab-b4" data-r style="--i:3"><b class="d">4.9<small>★</small></b><span>From 2,000+ reviews</span></div>
    <figure class="ab-b5" data-r style="--i:4">${sImg('about-story-2', 'loading="lazy"')}</figure>
    <div class="ab-st ab-b6" data-r style="--i:5"><b class="d">50+</b><span>Designs and counting</span></div>
  </div></section>
  <section class="w ab-sec"><div class="ab-vals">
    <div class="ab-vh" data-o><span class="chip"><i></i>WHAT WE STAND FOR</span><h2 class="d">EVERYDAY TEES, <span class="grad">LOUD DETAILS</span></h2><p class="mut">Every piece is designed and printed in India on premium 100% cotton, cut with a relaxed drop shoulder that looks as good as it feels.</p><div class="cta"><a class="btn p" href="#shop">Shop the collection ${I('arrow', 'ar')}</a><a class="btn o" href="#contact">Visit the store</a></div></div>
    <div class="ab-vg">${vals.map(([ic, t, d], i) => `<div class="ab-v" data-r style="--i:${i}"><span class="ab-vi">${I(ic)}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  </div></section>
  <section class="w ab-sec">${sh('HOW IT’S MADE', 'FROM IDEA TO STREET', 'Three steps, start to finish.')}<ol class="ab-steps">${steps.map(([ic, t, d], i) => `<li data-r style="--i:${i}"><span class="ab-n d">0${i + 1}</span><span class="ab-si">${I(ic)}</span><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol></section>
  <section class="w ab-sec ab-last"><div class="ab-cta" data-r><div class="ab-ct"><span class="chip"><i></i>VISIT OUR STORE</span><h2 class="d">COME SAY HI IN <span class="grad">VELLORE</span></h2><p class="mut">1D, Bazaar Street, Vettuvanam, Vellore 635809<br>Mon – Sat 10 AM – 8 PM · Sunday 11 AM – 6 PM</p></div><div class="ab-ca"><a class="btn p" href="https://maps.app.goo.gl/tY2PaHrWY7hsLT3a6" target="_blank" rel="noopener">${I('nav')} Get directions</a><a class="btn o" href="tel:+919994005696">${I('phone')} Call the store</a></div></div></section>`;
}

function contact() {
  const ch = [['chat', 'WhatsApp', '+91 99940 05696', 'Fastest reply', 'https://wa.me/919994005696'], ['phone', 'Call us', '+91 99940 05696', 'Mon – Sat, 10 AM – 8 PM', 'tel:+919994005696'], ['mail', 'Email', 'support@inkdapper.com', 'Replies within a day', 'mailto:support@inkdapper.com'], ['insta', 'Instagram', '@ink_dapper', 'DMs are open', 'https://www.instagram.com/ink_dapper']];
  const quick = [['#orders', 'box', 'Track my order'], ['#shipping', 'truck', 'Shipping & delivery'], ['#refund', 'undo', 'Cancellation & refund'], ['#chat', 'chat', 'Live chat'], ['#bulk', 'users', 'Bulk orders']];
  return `<section class="w ph ct-h">${crumb('<span>Contact</span>')}<div class="ct-top"><div><h1 class="d">LET’S <span class="grad">TALK</span></h1><p class="mut">Questions about sizing, orders or bulk prints? Pick a channel or send a message — we usually reply within a day.</p></div><span class="ct-on"><i></i>Support hours · Mon – Sat, 10 AM – 8 PM</span></div></section>
  <section class="w ct-b"><div class="ct-chs">${ch.map(([ic, t, v, s, h], i) => `<a href="${h}" ${h.startsWith('http') ? 'target="_blank" rel="noopener"' : ''} data-r style="--i:${i}"><span class="ct-ic">${I(ic)}</span><span class="ct-tx"><b>${t}</b><span>${v}</span><small>${s}</small></span><span class="ct-go">${I('arrow')}</span></a>`).join('')}</div>
  <div class="ct-g">
    <form class="ct-f" id="ctf" novalidate data-r>
      <div class="ct-fh"><span class="ct-fi">${I('send')}</span><div><h2 class="d">SEND A MESSAGE</h2><p class="note" style="margin:0">We’ll reply to your email.</p></div></div>
      <div class="ct-fb" id="ctfb">
        <div class="fld"><label id="tpl">What’s it about?</label><div class="ct-tp" role="radiogroup" aria-labelledby="tpl">${[['Order', 'box', 'Track it'], ['Sizing', 'shirt', 'Find your fit'], ['Bulk order', 'users', '10+ pieces'], ['Custom print', 'printer', 'Your design'], ['Other', 'chat', 'Anything else']].map(([x, ic, d], i) => `<label class="tp" style="--i:${i}"><input type="radio" name="tp" value="${x}" ${i ? '' : 'checked'}><span class="tp-c"><span class="tp-i">${I(ic)}</span><b>${x}</b><small>${d}</small><i class="tp-k">${I('check')}</i></span></label>`).join('')}</div></div>
        <div class="row2"><div class="fld"><label for="tn">Name</label><input class="inp" id="tn" autocomplete="name" placeholder="Your name"><div class="err"></div></div><div class="fld"><label for="te">Email</label><input class="inp" id="te" type="email" autocomplete="email" placeholder="you@example.com"><div class="err"></div></div></div>
        <div class="fld" id="toW"><label for="to">Order ID <span class="ct-op">optional</span></label><input class="inp" id="to" placeholder="e.g. ID-20481" autocomplete="off"></div>
        <div class="fld"><label for="tm">Message</label><textarea class="inp" id="tm" maxlength="600" placeholder="Tell us a little more…"></textarea><div class="ct-mf"><div class="err"></div><small id="tmc">0 / 600</small></div></div>
        <button class="btn p blk" type="submit">Send message ${I('send')}</button>
      </div>
      <div class="ct-ok" id="ctok" hidden></div>
    </form>
    <aside class="ct-side">
      <div class="ct-map" data-r>
        <a class="ct-mv" href="https://maps.app.goo.gl/tY2PaHrWY7hsLT3a6" target="_blank" rel="noopener" aria-label="Open the store location in Google Maps"><svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="mg" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0v22" fill="none" stroke="rgba(255,255,255,.05)"/></pattern></defs><rect width="400" height="220" fill="#141416"/><rect width="400" height="220" fill="url(#mg)"/><path d="M-10 160C80 140 120 175 210 150S330 90 410 105" stroke="#1d2b3a" stroke-width="26" fill="none"/><g stroke="#2a2a2f" stroke-width="10" fill="none" stroke-linecap="round"><path d="M40-10 70 230M-10 70h420M150-10l40 240M300-10l-30 240M-10 120c120 10 220-20 420 0"/></g><g stroke="#3a3a40" stroke-width="4" fill="none"><path d="M110 0v220M230 0 250 220M0 30h400M0 190h400M350 0v220"/></g><g fill="#1c1c20"><rect x="78" y="80" width="62" height="34" rx="6"/><rect x="200" y="78" width="60" height="38" rx="6"/><rect x="286" y="128" width="54" height="50" rx="6"/><rect x="120" y="130" width="70" height="40" rx="6"/></g></svg><span class="ct-pin"><i></i>${I('pin')}</span><span class="ct-mt">Open in Maps ${I('ext')}</span></a>
        <div class="ct-mb"><span class="chip"><i></i>VISIT OUR STORE</span><h3 class="d">INK DAPPER STORE</h3><p class="mut">1D, Bazaar Street, Vettuvanam<br>Vellore 635809, Tamil Nadu</p>
          <ul class="ct-hr"><li><span>Mon – Sat</span><b>10 AM – 8 PM</b></li><li><span>Sunday</span><b>11 AM – 6 PM</b></li></ul>
          <div class="ct-ma"><a class="btn p" href="https://maps.app.goo.gl/tY2PaHrWY7hsLT3a6" target="_blank" rel="noopener">${I('nav')} Directions</a><a class="btn o" href="tel:+919994005696">${I('phone')} Call</a></div></div>
      </div>
      <div class="ct-q" data-r><h3>Quick answers</h3>${quick.map(([h, ic, t]) => `<a href="${h}"><span>${I(ic)}</span>${t}${I('right', 'cv')}</a>`).join('')}</div>
    </aside>
  </div></section>`;
}

/* ---------- AI Designer + Custom studio (preview mock-up of the live tools) ---------- */
const TEES = [['black', 'Black', '#151515'], ['white', 'White', '#f2f0ea'], ['maroon', 'Maroon', '#6e1426'], ['mustard', 'Mustard', '#d8a128'], ['beige', 'Beige', '#dccaa9'], ['caramel', 'Caramel', '#b37b4b']];
const STY = [['vector', '◈', 'Vector', 'Clean bold shapes'], ['vintage', '⌘', 'Vintage', 'Retro badge feel'], ['streetwear', '◉', 'Street', 'Urban bold type'], ['anime', '✦', 'Anime', 'Manga energy'], ['minimalist', '◻', 'Minimal', 'Simple and elegant'], ['realistic', '◆', 'Realistic', 'Rich, glossy detail']];
const IDEAS = ['Cyberpunk tiger with neon glowing eyes', 'Astronaut surfing a galaxy wave', 'Samurai wolf under a full moon', 'Dragon made of fire and lightning', 'Skeleton riding a motorcycle', 'Lotus flower with geometric patterns'];
const BLENDS = [['auto', 'Auto'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['normal', 'Normal']];
const TEE_R = 720 / 992, PRICE_C = 699;
const SDEF = { w: 44, h: 32, x: 50, y: 21, op: 100, rot: 0, blend: 'auto', bs: 100 };
const ST = { kind: 'ai', mode: 'ai', tee: 'black', prompt: '', neg: '', showNeg: false, style: 'vector', art: null, artR: 1, up: null, upName: '', upR: 1, lock: true, step: 'design', adj: 'size', size: '', qty: 1, side: 'Front', fit: 'Men', busy: false, vers: [], ...SDEF };
S.cust = load('cust', []);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stSrc = () => (ST.mode === 'up' ? ST.up : ST.art);
const stRatio = () => (ST.mode === 'up' ? ST.upR : ST.artR);
const stBlend = () => (ST.blend === 'auto' ? (['white', 'beige'].includes(ST.tee) ? 'multiply' : 'screen') : ST.blend);
const teeName = () => TEES.find((t) => t[0] === ST.tee)[1];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fitH = (w) => clamp(Math.round(w * TEE_R * stRatio()), 10, 100);

function ai() { return studio('ai') }
function custom() { return studio('custom') }
function studio(kind) {
  ST.kind = kind; if (kind === 'custom') ST.mode = 'up';
  const isAI = kind === 'ai';
  return `<div id="studio" class="st ${isAI ? 'stk-ai' : 'stk-cu'}"><section class="w st-head">${crumb(`<span>${isAI ? 'AI Designer' : 'Custom studio'}</span>`)}
  <div class="st-ht"><div class="st-hl"><span class="chip"><i></i>${isAI ? 'AI DESIGN STUDIO' : 'CUSTOM STUDIO'}</span><h1 class="d">${isAI ? 'TYPE IT. <span class="grad">WEAR IT.</span>' : 'YOUR ART. <span class="grad">OUR TEE.</span>'}</h1><p class="mut">${isAI ? 'Describe a design, see it on the tee instantly, then fine-tune it and order.' : 'Upload your artwork, place it on the tee and order your one-off print.'}</p></div>
  ${isAI ? `<div class="seg2 st-mode ${ST.mode === 'up' ? 'r' : ''}" id="stMode" role="tablist" aria-label="How to start"><span class="pill"></span><button role="tab" data-mode="ai" class="${ST.mode === 'ai' ? 'on' : ''}" aria-selected="${ST.mode === 'ai'}">${I('sparkle')} Generate</button><button role="tab" data-mode="up" class="${ST.mode === 'up' ? 'on' : ''}" aria-selected="${ST.mode === 'up'}">${I('upload')} Upload</button></div>` : `<a class="st-alt" href="#ai"><span class="st-alti">${I('sparkle')}</span><span><b>No artwork yet?</b><small>Create one with the AI Designer</small></span>${I('arrow')}</a>`}</div>
  <ul class="st-feat"><li>${I('bolt')}Live preview</li><li>${I('shirt')}6 tee colours</li><li>${I('printer')}Print-ready file</li><li>${I('truck')}Ships across India</li></ul></section>
  <section class="w st-main" id="stMain"><div class="st-grid">
    <div class="st-left">
      <div class="st-stage" id="stage">
        <div class="st-tee" id="tee"><img id="teeImg" src="img/tee-${ST.tee}.webp" alt="${teeName()} oversized tee mock-up" draggable="false"><div class="st-guide"><span>Print area</span></div><div id="artL"></div></div>
        <div class="st-busy" id="busy" hidden><div class="st-orb"></div><b id="busyT">Reading your prompt…</b><div class="st-pb"><i></i></div></div>
        <div class="st-tl"><span class="st-badge">${I('shirt')}<span id="sideB">${ST.side} print · ${teeName()}</span></span></div>
        <div class="st-tr"><button class="ib" data-st="reset" aria-label="Reset placement" title="Reset placement">${I('reset')}</button><button class="ib" data-st="dl" aria-label="Download preview" title="Download preview">${I('dl')}</button><button class="ib" data-st="full" aria-label="Full-screen preview" title="Full-screen preview">${I('expand')}</button></div>
        <p class="st-tip" id="stTip">${I('move')}<span>Drag the design to move it</span></p>
      </div>
      <div class="st-colors"><div class="st-cl">Tee colour <b id="teeName">${teeName()}</b></div><div class="st-sws" role="radiogroup" aria-label="Tee colour">${TEES.map(([k, l, c]) => `<button role="radio" data-tee="${k}" style="--c:${c}" aria-label="${l}" aria-checked="${ST.tee === k}" class="${ST.tee === k ? 'on' : ''}"></button>`).join('')}</div></div>
      <div class="st-vers" id="vers"></div>
    </div>
    <div class="st-panel">
      <div class="seg st-steps" id="stSteps" role="tablist" aria-label="Steps"><span class="pill"></span>${[['design', 'Design'], ['adjust', 'Adjust'], ['order', 'Order']].map(([k, l], i) => `<button role="tab" data-step="${k}"><i>${i + 1}</i>${l}</button>`).join('')}</div>
      <div class="st-body" id="stBody"></div>
    </div>
  </div></section></div>`;
}

const sld = (k, l, mn, mx, u) => `<div class="st-sl"><div class="st-slh"><label for="sl-${k}">${l}</label><output id="o-${k}">${ST[k]}${u}</output></div><input type="range" id="sl-${k}" data-k="${k}" data-u="${u}" min="${mn}" max="${mx}" value="${ST[k]}" style="--p:${(ST[k] - mn) / (mx - mn) * 100}%"></div>`;
function stPane() {
  const b = $('#stBody'); if (!b) return;
  $$('#stSteps [data-step]').forEach((x) => { x.classList.toggle('on', x.dataset.step === ST.step); x.setAttribute('aria-selected', x.dataset.step === ST.step) });
  pill($('#stSteps'));
  $('#stMain').classList.toggle('adj', ST.step === 'adjust');
  const has = !!stSrc();
  let h = '';
  if (ST.step === 'design' && ST.mode === 'ai') {
    h = `<div class="st-card"><label class="st-lbl" for="prompt">Describe your design</label>
      <div class="st-prompt"><textarea id="prompt" maxlength="400" rows="4" placeholder="e.g. Cyberpunk tiger with neon glowing eyes, bold graphic style">${esc(ST.prompt)}</textarea><div class="st-pf"><span class="st-kb"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> to generate</span><span id="pc">${ST.prompt.length} / 400</span></div></div>
      <button class="st-more ${ST.showNeg ? 'on' : ''}" id="negT" aria-expanded="${ST.showNeg}" aria-controls="negW">${I('plus')}Things to avoid <small>optional</small></button>
      <div id="negW" ${ST.showNeg ? '' : 'hidden'}><textarea class="inp st-neg" id="neg" rows="2" placeholder="e.g. blurry, text, watermark, low quality">${esc(ST.neg)}</textarea></div></div>
    <div class="st-card"><div class="st-lbl">Art style</div><div class="st-styles" role="radiogroup" aria-label="Art style">${STY.map(([k, g, l, d]) => `<button role="radio" data-sty="${k}" class="${ST.style === k ? 'on' : ''}" aria-checked="${ST.style === k}"><span class="st-g">${g}</span><b>${l}</b><small>${d}</small></button>`).join('')}</div></div>
    <div class="st-card"><div class="st-lbl">Need ideas?</div><div class="st-ideas">${IDEAS.map((x) => `<button data-idea="${esc(x)}">${x}</button>`).join('')}</div></div>
    <div class="st-foot"><button class="btn p blk st-gen" id="gen">${I('sparkle')}<span>${ST.art ? 'Regenerate design' : 'Generate design'}</span></button>${ST.art ? `<button class="btn o blk" data-go="adjust">Next: adjust placement ${I('arrow', 'ar')}</button>` : ''}<p class="note st-note">${I('eye')}Preview: this mock-up draws a sample graphic from your words. On the live site the AI Designer creates real, print-ready artwork.</p></div>`;
  } else if (ST.step === 'design') {
    h = `<div class="st-card">${ST.up ? `<div class="st-file"><img src="${ST.up}" alt=""><div><b>${esc(ST.upName)}</b><small>${I('check')}Ready to print</small></div><button class="ib" data-st="rm" aria-label="Remove artwork">${I('x')}</button></div>` : ''}
      <label class="st-drop" id="drop"><input type="file" id="upf" accept="image/png,image/jpeg,image/svg+xml,image/webp"><span class="st-dorb">${I('upload')}</span><b>${ST.up ? 'Replace artwork' : 'Drop your artwork here'}</b><small>PNG · JPG · SVG · WebP · up to 10 MB</small><span class="btn o st-browse">${I('image')} Browse files</span></label>
      <ul class="st-tips"><li>${I('check')}A transparent PNG gives the cleanest print</li><li>${I('check')}2000 px or wider keeps it sharp</li><li>${I('check')}Size, position and blend are adjustable next</li></ul></div>
    <div class="st-foot"><button class="btn p blk" data-go="adjust" ${ST.up ? '' : 'disabled'}>Next: adjust placement ${I('arrow', 'ar')}</button>${ST.kind === 'custom' ? '' : `<p class="note st-note">${I('eye')}Preview: your file stays on this device.</p>`}</div>`;
  } else if (ST.step === 'adjust') {
    const A = { size: `${sld('w', 'Width', 15, 100, '%')}${sld('h', 'Height', 10, 100, '%')}<label class="tgl st-lock"><div><b>Keep proportions</b><span>Width and height change together</span></div><input type="checkbox" id="lock" ${ST.lock ? 'checked' : ''}><i></i></label>`,
      pos: `${sld('x', 'Horizontal', 10, 90, '%')}${sld('y', 'Vertical', 5, 75, '%')}<div class="st-pad" role="group" aria-label="Nudge design"><button data-nudge="0,-1" aria-label="Move up">${I('left', 'up')}</button><button data-nudge="-1,0" aria-label="Move left">${I('left')}</button><button data-nudge="c" aria-label="Centre horizontally">${I('move')}</button><button data-nudge="1,0" aria-label="Move right">${I('right')}</button><button data-nudge="0,1" aria-label="Move down">${I('right', 'dn')}</button></div>`,
      look: `${sld('op', 'Opacity', 10, 100, '%')}${sld('rot', 'Rotation', -180, 180, '°')}<div class="st-quick">${[-90, -15, 0, 15, 90].map((d) => `<button data-rot="${d}" class="${ST.rot === d ? 'on' : ''}">${d > 0 ? '+' : ''}${d}°</button>`).join('')}</div>`,
      blend: `<div class="st-blends" role="radiogroup" aria-label="Blend mode">${BLENDS.map(([k, l]) => `<button role="radio" data-blend="${k}" class="${ST.blend === k ? 'on' : ''}" aria-checked="${ST.blend === k}">${l}${k === 'auto' ? `<small>${stBlend()}</small>` : ''}</button>`).join('')}</div>${sld("bs", "Blend strength", 0, 100, "%")}<p class="note" style="margin:0">Auto uses Multiply on light tees and Screen on dark tees, so the print looks inked into the fabric.</p>` };
    h = `<div class="st-card"><div class="st-sub" role="tablist">${[['size', 'scale', 'Size'], ['pos', 'move', 'Position'], ['look', 'drop', 'Look'], ['blend', 'layers', 'Blend']].map(([k, ic, l]) => `<button role="tab" data-adj="${k}" class="${ST.adj === k ? 'on' : ''}" aria-selected="${ST.adj === k}">${I(ic)}<span>${l}</span></button>`).join('')}</div>
      ${has ? `<div class="st-adj">${A[ST.adj]}</div><button class="st-rst" data-st="reset">${I('reset')} Reset placement</button>` : `<div class="st-nada">${I('image')}<p>Add a design first, then fine-tune it here.</p><button class="btn o" data-go="design">Go to design</button></div>`}</div>
    <div class="st-foot st-two"><button class="btn o" data-go="design">${I('left')} Back</button><button class="btn p" data-go="order">Next: order ${I('arrow', 'ar')}</button></div>`;
  } else {
    h = `<div class="st-card st-sum"><div class="st-mini" id="mini">${has ? '' : I('shirt')}</div><div class="st-si"><span class="lab">${ST.mode === 'ai' ? 'AI GENERATED' : 'CUSTOM UPLOAD'}</span><b>Custom oversized tee</b><small>${teeName()} · ${ST.side} print${ST.kind === 'custom' ? ' · ' + ST.fit : ''}</small><div class="pr"><b>${rs(PRICE_C)}</b><span class="note">each</span></div></div></div>
    ${ST.kind === 'custom' ? `<div class="st-card"><div class="st-lbl">Print side</div><div class="seg3 st-s2">${['Front', 'Back'].map((x) => `<label><input type="radio" name="sside" value="${x}" ${ST.side === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div><div class="st-lbl">Fit</div><div class="seg3 st-s2">${['Men', 'Women'].map((x) => `<label><input type="radio" name="sfit" value="${x}" ${ST.fit === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div></div>` : ''}
    <div class="st-card"><div class="st-lbl">Size <span id="stSzL">${ST.size ? 'Size ' + ST.size : 'Pick one'}</span></div><div class="sizes" id="stSizes" role="radiogroup" aria-label="Size">${SIZES.map((s) => `<button class="sz ${ST.size === s ? 'on' : ''}" data-ssz="${s}" role="radio" aria-checked="${ST.size === s}">${s}</button>`).join('')}</div>
      <div class="st-qr"><span class="st-lbl" style="margin:0">Quantity</span><div class="qty"><button data-sq="-1" aria-label="Decrease quantity">−</button><output id="sqv">${ST.qty}</output><button data-sq="1" aria-label="Increase quantity">+</button></div></div>
      <div class="st-tot"><span>Total</span><b id="stTot">${rs(PRICE_C * ST.qty)}</b></div></div>
    <div class="st-foot"><button class="btn p blk" id="stAdd">${I('bag')} Add to bag</button><button class="btn o blk" data-go="adjust">${I('left')} Back to adjust</button><p class="note st-note">${I('eye')}Preview: your design is saved with the bag item on this device only.</p></div>`;
  }
  b.innerHTML = `<div class="st-pane">${h}</div>`;
  if (ST.step === 'order' && has) stMini();
}
let stKey = '';
function stArt() {
  const L = $('#artL'); if (!L) return;
  const src = stSrc(), mode = stBlend(), split = src && mode !== 'normal' && ST.bs < 100;
  const box = `left:${ST.x}%;top:${ST.y}%;width:${ST.w}%;height:${ST.h}%;transform:translateX(-50%) rotate(${ST.rot}deg)`;
  const key = `${src ? src.length + src.slice(-40) : 0}|${mode}|${split}`;
  const o1 = ST.op / 100 * (100 - ST.bs) / 100, o2 = mode === 'normal' ? ST.op / 100 : ST.op / 100 * ST.bs / 100;
  if (key !== stKey) {
    stKey = key;
    L.innerHTML = src ? `${split ? `<img class="st-ai" src="${src}" alt="" draggable="false">` : ''}<img class="st-ai m" src="${src}" alt="Your design" draggable="false"><div class="st-sel" id="sel" tabindex="0" role="slider" aria-label="Design position. Use arrow keys to move."><i></i><i></i><i></i><i></i></div>`
      : `<div class="st-ph" id="sph">${I('sparkle')}<span>${ST.mode === 'up' ? 'Your artwork goes here' : 'Your design appears here'}</span></div>`;
  }
  const imgs = $$('.st-ai', L);
  imgs.forEach((im2, i) => { im2.style.cssText = `${box};mix-blend-mode:${i === imgs.length - 1 ? mode : 'normal'};opacity:${i === imgs.length - 1 ? o2 : o1}` });
  const sel = $('#sel'); if (sel) { sel.style.cssText = box; sel.setAttribute('aria-valuetext', `${ST.x}% across, ${ST.y}% down`) }
  const ph = $('#sph'); if (ph) ph.style.cssText = `left:50%;top:${SDEF.y}%;width:${SDEF.w}%;height:${Math.round(SDEF.w * TEE_R)}%;transform:translateX(-50%)`;
  $('#stage').classList.toggle('has', !!src); $('#stage').classList.toggle('st-light', ['white', 'beige'].includes(ST.tee));
}
function stSync() { ['w', 'h', 'x', 'y', 'op', 'rot', 'bs'].forEach((k) => { const r = $('#sl-' + k); if (!r) return; r.value = ST[k]; r.style.setProperty('--p', (ST[k] - r.min) / (r.max - r.min) * 100 + '%'); $('#o-' + k).textContent = ST[k] + r.dataset.u }); $$('[data-rot]').forEach((b) => b.classList.toggle('on', +b.dataset.rot === ST.rot)) }
function stVers() {
  const v = $('#vers'); if (!v) return;
  v.innerHTML = ST.mode === 'ai' && ST.vers.length > 1 ? `<span class="st-cl">Versions</span><div class="st-vl">${ST.vers.map((x, i) => `<button data-ver="${i}" class="${x.src === ST.art ? 'on' : ''}" aria-label="Use version ${i + 1}: ${esc(x.p)}"><img src="${x.src}" alt=""></button>`).join('')}</div>` : '';
}
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src });
async function stCompose(W) {
  const tee = await loadImg(`img/tee-${ST.tee}.webp`), H = Math.round(W / TEE_R);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.drawImage(tee, 0, 0, W, H);
  const src = stSrc();
  if (src) {
    const a = await loadImg(src), dw = W * ST.w / 100, dh = H * ST.h / 100, mode = stBlend();
    x.save(); x.translate(W * ST.x / 100, H * ST.y / 100 + dh / 2); x.rotate(ST.rot * Math.PI / 180);
    const draw = (op, al) => { x.globalCompositeOperation = op; x.globalAlpha = al; x.drawImage(a, -dw / 2, -dh / 2, dw, dh) };
    if (mode !== 'normal' && ST.bs < 100) draw('source-over', ST.op / 100 * (100 - ST.bs) / 100);
    draw(mode === 'normal' ? 'source-over' : mode, mode === 'normal' ? ST.op / 100 : ST.op / 100 * ST.bs / 100);
    x.restore();
  }
  return c;
}
async function stMini() { try { const c = await stCompose(240); const m = $('#mini'); if (m) m.innerHTML = `<img src="${c.toDataURL('image/jpeg', .85)}" alt="Your tee">` } catch {} }
function stAspect(src, cb) { loadImg(src).then((i) => cb(i.naturalHeight / i.naturalWidth || 1)).catch(() => cb(1)) }
function stFile(f) {
  if (!f) return;
  if (!/^image\/(png|jpe?g|svg\+xml|webp)$/.test(f.type)) { toast('Please choose a PNG, JPG, SVG or WebP image', 0, 1); return }
  if (f.size > 10 * 1024 * 1024) { toast('That file is over 10 MB — try a smaller one', 0, 1); return }
  const rd = new FileReader();
  rd.onload = () => { ST.up = rd.result; ST.upName = f.name; ST.mode = 'up'; stAspect(ST.up, (r) => { ST.upR = r; Object.assign(ST, SDEF); if (ST.lock) ST.h = fitH(ST.w); stArt(); stPane(); toast('Artwork added — drag it into place'); }) };
  rd.readAsDataURL(f);
}
async function stGen() {
  const p = ST.prompt.trim();
  if (p.length < 5) { toast(p ? 'Add a few more words so the design has something to work with' : 'Describe your design first', 0, 1); $('#prompt')?.focus(); return }
  if (ST.busy) return; ST.busy = true;
  const g = $('#gen'), bz = $('#busy'); g.disabled = true; g.querySelector('span').textContent = 'Generating…'; g.classList.add('busy'); bz.hidden = false;
  const msgs = ['Reading your prompt…', `Sketching in ${STY.find((s) => s[0] === ST.style)[2].toLowerCase()} style…`, 'Inking the details…', 'Placing it on your tee…'];
  for (const m of msgs) { $('#busyT').textContent = m; await wait(reduce ? 60 : 560) }
  ST.art = artSVG(p, ST.style); ST.artR = 1; ST.vers = [{ src: ST.art, p }].concat(ST.vers.filter((v) => v.src !== ST.art)).slice(0, 5);
  if (ST.lock) ST.h = fitH(ST.w);
  ST.busy = false; bz.hidden = true; stArt(); stVers(); stPane(); stSync();
  toast('Design ready — drag it into place or fine-tune it in Adjust');
}
function stTee(k) {
  ST.tee = k; const img = $('#teeImg'); img.classList.add('sw'); setTimeout(() => { img.src = `img/tee-${k}.webp`; img.alt = `${teeName()} oversized tee mock-up`; img.onload = () => img.classList.remove('sw') }, 160);
  $$('[data-tee]').forEach((b) => { b.classList.toggle('on', b.dataset.tee === k); b.setAttribute('aria-checked', b.dataset.tee === k) });
  $('#teeName').textContent = teeName(); $('#sideB').textContent = `${ST.side} print · ${teeName()}`;
  stArt(); if (ST.step !== 'design') stPane();
}
async function stAdd(btn) {
  if (!stSrc()) { toast(ST.mode === 'ai' ? 'Generate a design first' : 'Upload your artwork first', 0, 1); ST.step = 'design'; stPane(); return }
  if (!ST.size) { const s = $('#stSizes'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); toast('Please pick a size first', 0, 1); return }
  let thumb = ''; try { thumb = (await stCompose(240)).toDataURL('image/jpeg', .8) } catch {}
  const id = 'cx-' + Date.now().toString(36);
  S.cust.push({ id, name: `Custom Tee · ${teeName()}${ST.kind === 'custom' ? ' · ' + ST.side : ''}`, cat: 'custom', label: 'CUSTOM DESIGN', price: PRICE_C, mrp: 0, n: 1, thumb });
  S.cust = S.cust.filter((c) => c.id === id || S.bag.some((l) => l.id === c.id)); save('cust', S.cust);
  addToBag(id, ST.size, ST.qty, btn);
  toast(`Added to bag<button data-open-bag>View bag</button>`, true);
}
function stWire() {
  const root = $('#studio'); if (!root) return;
  stArt(); stPane(); stVers();
  if (ST.kind === 'ai') pill($('#stMode'));
  root.addEventListener('click', (e) => {
    const t = e.target, q = (s) => t.closest(s);
    if (q('[data-mode]')) { ST.mode = q('[data-mode]').dataset.mode; ST.step = 'design'; $$('#stMode [data-mode]').forEach((b) => { b.classList.toggle('on', b.dataset.mode === ST.mode); b.setAttribute('aria-selected', b.dataset.mode === ST.mode) }); $('#stMode').classList.toggle('r', ST.mode === 'up'); stKey = ''; stArt(); stVers(); stPane(); return }
    if (q('[data-step]')) { ST.step = q('[data-step]').dataset.step; stPane(); return }
    if (q('[data-go]')) { ST.step = q('[data-go]').dataset.go; stPane(); if (innerWidth < 900) $('#stSteps').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return }
    if (q('[data-tee]')) { stTee(q('[data-tee]').dataset.tee); return }
    if (q('[data-sty]')) { ST.style = q('[data-sty]').dataset.sty; $$('[data-sty]').forEach((b) => { b.classList.toggle('on', b.dataset.sty === ST.style); b.setAttribute('aria-checked', b.dataset.sty === ST.style) }); return }
    if (q('[data-idea]')) { ST.prompt = q('[data-idea]').dataset.idea; const p = $('#prompt'); p.value = ST.prompt; $('#pc').textContent = `${ST.prompt.length} / 400`; p.focus(); return }
    if (q('#negT')) { ST.showNeg = !ST.showNeg; $('#negW').hidden = !ST.showNeg; q('#negT').classList.toggle('on', ST.showNeg); q('#negT').setAttribute('aria-expanded', ST.showNeg); if (ST.showNeg) $('#neg').focus(); return }
    if (q('#gen')) { stGen(); return }
    if (q('[data-adj]')) { ST.adj = q('[data-adj]').dataset.adj; stPane(); return }
    if (q('[data-blend]')) { ST.blend = q('[data-blend]').dataset.blend; stArt(); stPane(); return }
    if (q('[data-rot]')) { ST.rot = +q('[data-rot]').dataset.rot; stArt(); stSync(); return }
    if (q('[data-nudge]')) { const v = q('[data-nudge]').dataset.nudge; if (v === 'c') ST.x = 50; else { const [dx, dy] = v.split(',').map(Number); ST.x = clamp(ST.x + dx * 2, 10, 90); ST.y = clamp(ST.y + dy * 2, 5, 75) } stArt(); stSync(); return }
    if (q('[data-ver]')) { const v = ST.vers[+q('[data-ver]').dataset.ver]; ST.art = v.src; ST.prompt = v.p; stArt(); stVers(); if (ST.step === 'design') stPane(); return }
    if (q('[data-ssz]')) { ST.size = q('[data-ssz]').dataset.ssz; $$('[data-ssz]').forEach((b) => { b.classList.toggle('on', b.dataset.ssz === ST.size); b.setAttribute('aria-checked', b.dataset.ssz === ST.size) }); $('#stSzL').textContent = 'Size ' + ST.size; return }
    if (q('[data-sq]')) { ST.qty = clamp(ST.qty + +q('[data-sq]').dataset.sq, 1, 20); $('#sqv').textContent = ST.qty; $('#stTot').textContent = rs(PRICE_C * ST.qty); return }
    if (q('#stAdd')) { stAdd(q('#stAdd')); return }
    const a = q('[data-st]'); if (!a) return;
    const k = a.dataset.st;
    if (k === 'reset') { Object.assign(ST, SDEF); if (ST.lock) ST.h = fitH(ST.w); stArt(); stSync(); if (ST.step === 'adjust') stPane(); toast('Placement reset') }
    if (k === 'rm') { ST.up = null; ST.upName = ''; stKey = ''; stArt(); stPane() }
    if (k === 'full') stCompose(1080).then((c) => lbox([c.toDataURL('image/jpeg', .92)], 0, 'Your design preview')).catch(() => toast('Preview is not available here', 0, 1));
    if (k === 'dl') stCompose(1500).then((c) => { const l = document.createElement('a'); l.download = `inkdapper-${ST.tee}-design.png`; l.href = c.toDataURL('image/png'); document.body.appendChild(l); l.click(); l.remove(); toast('Preview image downloaded') }).catch(() => toast('Download is not available here', 0, 1));
  });
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'prompt') { ST.prompt = t.value; $('#pc').textContent = `${t.value.length} / 400`; return }
    if (t.id === 'neg') { ST.neg = t.value; return }
    if (t.matches('input[type=range][data-k]')) {
      const k = t.dataset.k; ST[k] = +t.value;
      if (ST.lock && k === 'w') ST.h = fitH(ST.w);
      if (ST.lock && k === 'h') ST.w = clamp(Math.round(ST.h / (TEE_R * stRatio())), 15, 100);
      stSync(); stArt();
    }
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'upf') stFile(t.files[0]);
    if (t.id === 'lock') { ST.lock = t.checked; if (ST.lock) { ST.h = fitH(ST.w); stArt(); stSync() } }
    if (t.name === 'sside') { ST.side = t.value; $('#sideB').textContent = `${ST.side} print · ${teeName()}`; stPane() }
    if (t.name === 'sfit') { ST.fit = t.value; stPane() }
  });
  root.addEventListener('keydown', (e) => {
    if (e.target.id === 'prompt' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); stGen() }
    if (e.target.id === 'sel' && /^Arrow/.test(e.key)) { e.preventDefault(); const s = e.shiftKey ? 5 : 1; if (e.key === 'ArrowLeft') ST.x -= s; if (e.key === 'ArrowRight') ST.x += s; if (e.key === 'ArrowUp') ST.y -= s; if (e.key === 'ArrowDown') ST.y += s; ST.x = clamp(ST.x, 10, 90); ST.y = clamp(ST.y, 5, 75); stArt(); stSync() }
  });
  ['dragover', 'dragenter'].forEach((ev) => root.addEventListener(ev, (e) => { if (!e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); root.classList.add('dz') }));
  ['dragleave', 'drop'].forEach((ev) => root.addEventListener(ev, (e) => { if (ev === 'dragleave' && root.contains(e.relatedTarget)) return; root.classList.remove('dz') }));
  root.addEventListener('drop', (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); if (ST.kind === 'ai' && ST.mode !== 'up') { ST.mode = 'up'; $$('#stMode [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === 'up')); $('#stMode').classList.add('r'); ST.step = 'design' } stFile(e.dataTransfer.files[0]) });
  const tee = $('#tee'); let drag = null;
  tee.addEventListener('pointerdown', (e) => { if (!e.target.closest('#sel')) return; e.preventDefault(); const r = tee.getBoundingClientRect(); drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sx: ST.x, sy: ST.y, w: r.width, h: r.height }; tee.setPointerCapture(e.pointerId); tee.classList.add('drag'); $('#stTip').classList.add('gone') });
  tee.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; ST.x = clamp(Math.round(drag.sx + (e.clientX - drag.x0) / drag.w * 100), 10, 90); ST.y = clamp(Math.round(drag.sy + (e.clientY - drag.y0) / drag.h * 100), 5, 75); stArt(); stSync() });
  const end = () => { if (!drag) return; drag = null; tee.classList.remove('drag') };
  tee.addEventListener('pointerup', end); tee.addEventListener('pointercancel', end);
}

/* sample artwork for the preview: a deterministic SVG built from the prompt words */
const hashS = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 };
const mul = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
function artSVG(prompt, style) {
  const r = mul(hashS(prompt.toLowerCase() + '|' + style)), pick = (a) => a[Math.floor(r() * a.length)], f = (n) => Math.round(n * 10) / 10;
  const STOP = new Set('the and with for from into under over your his her its their are was made style graphic design bold neon glowing that this very some made art tee shirt'.split(' '));
  const ws = prompt.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()));
  const t1 = (ws[0] || 'INK').slice(0, 10), t2 = (ws[1] || 'DAPPER').slice(0, 12), t3 = (ws[2] || ws[0] || 'ORIGINAL').slice(0, 12);
  const fit = (t, w, mx) => f(Math.min(mx, w / (t.length * 0.5)));
  const ink = ['white', 'beige'].includes(ST.tee) ? '#151515' : '#f5f2ed';
  const PAL = { vector: [['#ff6a1a', '#ffc93c', '#f5f2ed', '#1b1b1f'], ['#00c2ff', '#ff3d7f', '#f5f2ed', '#141424'], ['#7cff6b', '#00b3a4', '#f5f2ed', '#10201a']], vintage: [['#e9d8b4', '#c4572e', '#2f4a3a', '#1d1a16'], ['#f1e3c6', '#8e2b2b', '#d39a3a', '#221b16']], streetwear: [['#ff2e63', '#08d9d6', '#f5f2ed', '#111111'], ['#ffe600', '#ff4d00', '#f5f2ed', '#0d0d0d']], anime: [['#ff4d6d', '#ffd166', '#4cc9f0', '#fdfcff'], ['#f72585', '#ffb703', '#4cc9f0', '#ffffff']], minimalist: [[ink, ink, ink, ink]], realistic: [['#ff7a18', '#ffd36e', '#ff3c6e', '#2a0f3d'], ['#3ad1ff', '#a066ff', '#ff6ad5', '#0b1030']] };
  const [c1, c2, c3, c4] = pick(PAL[style]);
  const T = (x, y, s, fill, txt, extra = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${fill}" text-anchor="middle" font-family="Impact,'Arial Black',sans-serif" ${extra}>${txt}</text>`;
  const star = (cx, cy, R, r0, n, rot = 0) => { let p = ''; for (let k = 0; k < n * 2; k++) { const a = rot + k * Math.PI / n - Math.PI / 2, rr = k % 2 ? r0 : R; p += `${f(cx + Math.cos(a) * rr)},${f(cy + Math.sin(a) * rr)} ` } return p };
  let b = '';
  if (style === 'vector') {
    const n = 14 + Math.floor(r() * 10); let rays = '';
    for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI * 2, a1 = a0 + Math.PI / n; rays += `<path d="M300 290L${f(300 + Math.cos(a0) * 300)} ${f(290 + Math.sin(a0) * 300)}L${f(300 + Math.cos(a1) * 300)} ${f(290 + Math.sin(a1) * 300)}Z"/>` }
    b = `<g fill="${c1}" opacity=".9">${rays}</g><circle cx="300" cy="290" r="205" fill="${c4}" stroke="${c2}" stroke-width="14"/><circle cx="300" cy="290" r="176" fill="none" stroke="${c3}" stroke-width="3" stroke-dasharray="4 12"/><polygon points="${star(300, 240, 118, 50, 5 + Math.floor(r() * 4), r())}" fill="${c2}"/><circle cx="300" cy="240" r="34" fill="${c4}"/>${T(300, 382, fit(t1, 330, 104), c3, t1, `stroke="${c4}" stroke-width="12" paint-order="stroke"`)}${T(300, 428, 30, c2, t2, 'letter-spacing="7"')}`;
  } else if (style === 'vintage') {
    let dots = ''; for (let k = 0; k < 170; k++) dots += `<circle cx="${f(r() * 600)}" cy="${f(r() * 600)}" r="${f(.6 + r() * 2.6)}" fill="#000"/>`;
    const ring = `${t1} • ${t2} • ${t3} • `.repeat(4).slice(0, 64);
    b = `<defs><path id="rp" d="M300,300 m-222,0 a222,222 0 1,1 444,0 a222,222 0 1,1 -444,0"/><mask id="dm"><rect width="600" height="600" fill="#fff"/>${dots}</mask></defs><g mask="url(#dm)"><circle cx="300" cy="300" r="272" fill="${c4}"/><circle cx="300" cy="300" r="258" fill="none" stroke="${c1}" stroke-width="6"/><text font-size="32" letter-spacing="5" fill="${c1}" font-family="Impact,'Arial Black',sans-serif"><textPath href="#rp">${ring}</textPath></text><circle cx="300" cy="300" r="190" fill="${c1}"/><circle cx="300" cy="300" r="178" fill="none" stroke="${c4}" stroke-width="3"/>${[-60, 0, 60].map((d) => `<polygon points="${star(300 + d, 168, 16, 7, 5)}" fill="${c2}"/>`).join('')}${T(300, 300, fit(t1, 300, 112), c4, t1)}<rect x="160" y="318" width="280" height="50" rx="4" fill="${c2}"/>${T(300, 354, 32, c1, t2, 'letter-spacing="6"')}${T(300, 412, 22, c4, 'INK DAPPER', 'letter-spacing="9"')}</g>`;
  } else if (style === 'streetwear') {
    const lines = [t1, t2, t3]; let bars = '', x = 160;
    while (x < 440) { const w = 2 + Math.floor(r() * 7); bars += `<rect x="${x}" y="486" width="${w}" height="44" fill="${c3}"/>`; x += w + 3 + Math.floor(r() * 6) }
    b = `${lines.map((l, i) => { const s = fit(l, 540, 150), y = 190 + i * 140; return i === 1 ? T(300, y, s, 'none', l, `stroke="${c1}" stroke-width="5"`) : T(300, y, s, i ? c2 : c3, l) }).join('')}<rect x="40" y="42" width="120" height="30" fill="${c1}"/>${T(100, 65, 20, c4, `IDP-${hashS(prompt) % 900 + 100}`)}${bars}${T(300, 566, 18, c2, `/// ${prompt.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 34)}`, 'letter-spacing="3"')}${[0, 1, 2].map(() => `<polygon points="${star(60 + r() * 480, 90 + r() * 400, 22, 5, 4)}" fill="${c2}"/>`).join('')}`;
  } else if (style === 'anime') {
    let sl = ''; for (let k = 0; k < 70; k++) { const a = r() * Math.PI * 2, r1 = 160 + r() * 40, r2 = 250 + r() * 50; sl += `<path d="M${f(300 + Math.cos(a) * r1)} ${f(300 + Math.sin(a) * r1)}L${f(300 + Math.cos(a) * r2)} ${f(300 + Math.sin(a) * r2)}" stroke-width="${f(1 + r() * 4)}"/>` }
    b = `<g stroke="${c4}" opacity=".85">${sl}</g><circle cx="300" cy="300" r="160" fill="${c1}"/><circle cx="340" cy="262" r="96" fill="${c2}" opacity=".9"/><polygon points="270,150 320,150 292,250 345,250 230,430 262,290 214,290" fill="${c3}" stroke="${c4}" stroke-width="6" stroke-linejoin="round"/><g transform="skewX(-12) translate(64 0)">${T(300, 372, fit(t1, 440, 128), c4, t1, `stroke="${c1}" stroke-width="14" paint-order="stroke"`)}</g>${T(300, 430, 34, c3, t2, `letter-spacing="10" stroke="${c4}" stroke-width="2" paint-order="stroke"`)}`;
  } else if (style === 'minimalist') {
    const shapes = [`<path d="M195 360 L255 270 L292 318 L340 244 L405 360" fill="none" stroke="${ink}" stroke-width="7" stroke-linejoin="round"/><circle cx="352" cy="198" r="20" fill="none" stroke="${ink}" stroke-width="6"/>`, `<path d="M180 300c40-40 80 40 120 0s80 40 120 0" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/><path d="M180 345c40-40 80 40 120 0s80 40 120 0" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/>`, `<path d="M330 200a95 95 0 1 0 0 190a120 120 0 0 1 0-190z" fill="none" stroke="${ink}" stroke-width="7"/>`];
    b = `<circle cx="300" cy="290" r="165" fill="none" stroke="${ink}" stroke-width="5"/>${pick(shapes)}${T(300, 520, 34, ink, t1, 'letter-spacing="16"')}${T(300, 556, 15, ink, t2, 'letter-spacing="10" opacity=".75"')}`;
  } else {
    let orbs = ''; for (let k = 0; k < 6; k++) orbs += `<circle cx="${f(220 + r() * 160)}" cy="${f(210 + r() * 160)}" r="${f(70 + r() * 90)}" fill="url(#g${k % 3})" opacity=".9"/>`;
    b = `<defs>${[c1, c2, c3].map((c, i) => `<radialGradient id="g${i}"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('')}<radialGradient id="gl" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".25" stop-color="${c2}"/><stop offset=".7" stop-color="${c1}"/><stop offset="1" stop-color="${c4}"/></radialGradient><filter id="bl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter></defs><g filter="url(#bl)">${orbs}</g><circle cx="300" cy="280" r="150" fill="url(#gl)"/><ellipse cx="300" cy="458" rx="120" ry="14" fill="${c4}" opacity=".5"/>${T(300, 540, fit(`${t1} ${t2}`, 520, 54), c2, `${t1} ${t2}`, 'letter-spacing="6"')}`;
  }
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">${b}</svg>`);
}

/* ---------- more data ---------- */
const BLOG = window.BLOG || [], POL = window.POL || {};
const LIVE = 'https://www.inkdapper.com';
const SOC = [['insta', 'Instagram', 'https://www.instagram.com/ink_dapper'], ['fb', 'Facebook', 'https://www.facebook.com/profile.php?id=61578085829726'], ['x', 'X (Twitter)', 'https://x.com/InkDapper'], ['chat', 'WhatsApp', 'https://wa.me/919994005696']];
const STEPS = ['Placed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'];
S.addr = load('addr', []); S.prefs = load('prefs', { ord: true, mkt: false, prod: true }); S.seen = load('seen', []); S.pin = load('pin', ''); S.rq = load('rq', []); S.placed = load('placed', []); S.rev = load('rev', []); S.help = load('help', {}); S.oact = load('oact', {}); S.cpn = ''; S.useCr = false; S.crUsed = load('crused', 0); S.ptab = 'overview'; S.otab = 'all'; S.after = '';
const initial = () => ((S.user && (S.user.name || S.user.email)) || '?').trim().charAt(0).toUpperCase();
const avatar = (cls = '') => S.user && S.user.avatar ? `<span class="avl ${cls}"><img src="${S.user.avatar}" alt=""></span>` : `<span class="avl ${cls}">${initial()}</span>`;
const points = () => Math.max(0, 240 + S.placed.reduce((a, o) => a + Math.floor(o.total / 10), 0) - (S.crUsed || 0));
const refCode = () => 'INK' + ((S.user && S.user.name) || 'DAPPER').replace(/[^a-z]/gi, '').slice(0, 5).toUpperCase() + '26';
const pageHead = (crumbs, title, sub = '') => `<section class="w ph">${crumb(...crumbs)}<h1 class="d">${title}</h1>${sub ? `<p class="mut" style="margin:0;max-width:640px">${sub}</p>` : ''}</section>`;
const needLogin = (to) => { if (S.user) return false; S.after = to; location.hash = 'login'; return true };
const BLOGIMG = { 'Style Guide': 'blue-4', Custom: 'kaalam-2', 'Fit Guide': 'beige-3', Culture: 'green-4', Printing: 'mcustom-1', Bulk: 'bsolid-3', Gifting: 'caramel-4' };
const bslot = (b) => { const i = SL ? SL.BLOG_CATS.indexOf(b.cat) : -1; return i < 0 ? null : slot('journal-' + i) };
const bimg = (b) => { const x = bslot(b); return x ? esc(x.src) : `img/${BLOGIMG[b.cat] || 'mustard-4'}.jpg` };
const bpos = (b) => { const x = bslot(b); return x ? `object-position:${x.x}% ${x.y}%` : '' };
const ctaHref = (to) => ({ '/collection': '#shop', '/ai-designer': '#ai', '/bulk': '#bulk', '/custom': '#custom', '/contact': '#contact' }[to] || '#shop');

/* sample orders (labelled as sample) + orders placed in this preview */
function allOrders() {
  const dd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) };
  const sample = [
    { id: 'ID-20481', items: [{ id: 'blue', s: 'L', q: 1 }], st: 2, date: dd(-2), eta: dd(4), pay: 'UPI · Razorpay', ret: '—', sample: 1 },
    { id: 'ID-20377', items: [{ id: 'bsolid', s: 'M', q: 2 }, { id: 'mustard', s: 'L', q: 1 }], st: 4, date: dd(-9), eta: dd(-4), pay: 'Cash on delivery', ret: dd(3), sample: 1 }
  ];
  return S.placed.map((o) => ({ ...o, st: 0, eta: 'In 5–7 days', ret: '—' })).concat(sample);
}
const oTotal = (o) => o.total || o.items.reduce((a, l) => a + byId(l.id).price * l.q, 0);

/* ---------- menu (mobile + desktop "more") ---------- */
function menu(open) {
  const m = $('#menu'), b = $('#openMenu');
  if (!open) { if (m.classList.contains('on')) { m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); b.setAttribute('aria-expanded', 'false'); b.classList.remove('x') } return }
  const u = S.user, here = navKey(cur || 'home');
  const L = (href, ic, t, sub, x) => `<a class="ml" href="${href}"${x ? ' target="_blank" rel="noopener"' : ''}><span class="mi">${I(ic)}</span><span class="mt"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${I(x ? 'ext' : 'right', 'mr')}</a>`;
  m.innerHTML = `<div class="mh"><a class="logo" href="#home"><span class="lt"><img src="${logoSrc()}" alt="" width="30" height="26" style="object-fit:contain"></span><span class="d wm">INK DAPPER</span></a><button class="ib" data-close aria-label="Close menu">${I('x')}</button></div>
  <div class="mbody mslim">
    ${u ? `<a class="mu2" href="#account">${avatar('sm')}<span class="mt"><b>${esc(u.name)}</b><small>${points()} credit points</small></span>${I('right', 'mr')}</a>`
      : `<div class="mua2"><a class="btn p" href="#login">Sign in</a><a class="btn o" href="#signup">Create account</a></div>`}
    <nav class="mmain" aria-label="Main menu">${[['shop', 'grid', 'Collection', 'All tees'], ['ai', 'sparkle', 'AI Designer', 'Describe it, we print it'], ['custom', 'camera', 'Custom studio', 'Upload your artwork'], ['swipe', 'heart', 'Style Swipe', 'Find your vibe in a minute'], ['orders', 'truck', 'Track my order', 'Live order status'], ['about', 'leaf', 'About us', 'Our story'], ['contact', 'chat', 'Help & contact', 'WhatsApp, call or email']].map(([k, ic, t, sub]) => `<a href="#${k}" class="${(cur || 'home') === k || (k === 'shop' && String(cur).startsWith('shop')) ? 'on' : ''}"><span class="mi">${I(ic)}</span><span class="mt"><b>${t.replace('&', '&amp;')}</b><small>${sub}</small></span>${I('right', 'mr')}</a>`).join('')}</nav>
    <div class="mfoot"><a class="app" href="https://inkdapper.com/downloads/inkdapper.apk">${I('android')}<span><small>GET IT FOR ANDROID</small><b>Download the App</b></span></a>${u ? `<button class="btn o" id="mOut">${I('out')} Sign out</button>` : ''}</div>
  </div>`;
  $$('.mbody>*', m).forEach((el, i) => el.style.setProperty('--i', i));
  drawer(false); sheet(false); search(false);
  m.classList.add('on'); m.setAttribute('aria-hidden', 'false'); b.setAttribute('aria-expanded', 'true'); b.classList.add('x'); $('#scrim').classList.add('on');
  m.scrollTop = 0;
  setTimeout(() => m.querySelector('[data-close]').focus(), 60);
  $('#mOut')?.addEventListener('click', signOut);
}
function signOut() { S.user = null; persist(); acctUI(); closeAll(); toast('Signed out'); location.hash = 'home' }
function acctUI() {
  const u = S.user;
  [$('#hAcct'), $('#bAcct')].forEach((a) => { if (!a) return; const old = a.querySelector('.avl'); old && old.remove(); a.querySelector('.ico').style.display = u ? 'none' : ''; if (u) a.insertAdjacentHTML('afterbegin', avatar('sm')) });
}

/* ---------- auth: sign in, create account, verify, forgot, reset ---------- */
const strength = (pw) => { if (pw.length < 8) return 0; if (/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/.test(pw)) return 3; if (/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(pw)) return 2; return 1 };
const strongPw = (pw) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&#]{8,}$/.test(pw);
const pwField = (id, label, ac, meter) => `<div class="fld"><label for="${id}">${label}</label><div class="pw"><input class="inp" id="${id}" type="password" autocomplete="${ac}"><button type="button" class="peek" data-peek="${id}" aria-label="Show password">${I('eye')}</button></div>${meter ? `<div class="pwm" id="${id}m" hidden><div class="bars"><i></i><i></i><i></i></div><span></span></div><ul class="req" id="${id}r">${[['len', '8+ characters'], ['up', 'Uppercase'], ['lo', 'Lowercase'], ['num', 'Number'], ['sp', 'Special (@$!%*?&)']].map(([k, t]) => `<li data-k="${k}">${I('check')}${t}</li>`).join('')}</ul>` : ''}<div class="err"></div></div>`;
const otp = (id) => `<div class="otp" id="${id}" role="group" aria-label="6-digit code">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" maxlength="6" autocomplete="${i ? 'off' : 'one-time-code'}" aria-label="Digit ${i + 1}">`).join('')}</div>`;
function authShell(inner, mode) {
  const vis = { login: ['blue-4', 'GOOD TO SEE YOU', 'Your drops, your orders, your credit points — all in one place.'], signup: ['green-4', 'JOIN THE DROP', 'Members get early access, credit points on every order and a 20% welcome code.'], verify: ['mustard-4', 'ALMOST THERE', 'One quick check and your account is ready.'], forgot: ['bsolid-4', 'NO STRESS', 'Reset your password in under a minute.'], reset: ['bsolid-4', 'NEW PASSWORD', 'Pick something strong you will remember.'] }[mode];
  return `<section class="authw"><div class="atop"><a class="logo" href="#home" aria-label="Ink Dapper home"><span class="lt"><img src="${logoSrc()}" alt="" width="30" height="26" style="object-fit:contain"></span><span class="d wm">INK DAPPER</span></a><a class="ib aclose" href="#home" aria-label="Close and go home">${I('x')}</a></div><div class="avis"><img src="img/${vis[0]}.jpg" alt="" fetchpriority="high"><div class="avc"><span class="chip"><i></i>INK DAPPER</span><div class="d">${vis[1]}</div><p>${vis[2]}</p><div class="aperks"><span>${I('gift')}Credit points</span><span>${I('truck')}Live tracking</span><span>${I('heart')}Saved styles</span></div></div></div>
  <div class="acard" data-mode="${mode}">${inner}</div></section>`;
}
function login() {
  return authShell(`<div class="ahd"><span class="chip"><i></i>SIGN IN</span><h1 class="d">WELCOME BACK</h1><p class="mut">Sign in with your email or phone number.</p></div>
  <form id="lf" novalidate class="af">
    <div class="fld"><label for="le">Email or phone</label><div class="iw">${I('user')}<input class="inp" id="le" autocomplete="username" placeholder="you@example.com or 98765 43210"></div><div class="err"></div></div>
    ${pwField('lp', 'Password', 'current-password')}
    <div class="arow"><label class="cbx"><input type="checkbox" id="lr" checked><span>${I('check')}</span>Remember me</label><a href="#forgot" class="lnk">Forgot password?</a></div>
    <button class="btn p blk" type="submit">Sign in ${I('arrow', 'ar')}</button>
  </form>
  <div class="or"><span>New to Ink Dapper?</span></div>
  <a class="btn o blk" href="#signup">Create an account</a>
  <p class="note ac">Preview: any email or 10-digit phone with any password signs you in on this device.</p>`, 'login');
}
function signup() {
  return authShell(`<div class="ahd"><div class="astep"><span class="on"><i>1</i>Details</span><hr><span><i>2</i>Verify</span><hr><span><i>3</i>Done</span></div><h1 class="d">CREATE ACCOUNT</h1><p class="mut">It takes less than a minute.</p></div>
  <form id="sf" novalidate class="af">
    <div class="fld"><label for="sn">Full name</label><div class="iw">${I('user')}<input class="inp" id="sn" autocomplete="name" placeholder="Your name"></div><div class="err"></div></div>
    <div class="fld"><label for="se">Email</label><div class="iw">${I('mail')}<input class="inp" id="se" type="email" autocomplete="email" placeholder="you@example.com"></div><div class="err"></div></div>
    <div class="fld"><label for="sp">Phone number</label><div class="iw ph91"><span>+91</span><input class="inp" id="sp" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="98765 43210"></div><div class="err"></div></div>
    ${pwField('spw', 'Password', 'new-password', 1)}
    <details class="refd"><summary>${I('gift')} Have a referral code? ${I('plus')}</summary><div class="fld" style="margin-top:10px"><label for="sr" class="sr">Referral code</label><input class="inp" id="sr" placeholder="e.g. INKARUN26" style="text-transform:uppercase"><div class="note">You and your friend both earn bonus credit points.</div></div></details>
    <label class="cbx"><input type="checkbox" id="st"><span>${I('check')}</span>I agree to the <a href="#terms" class="lnk">Terms</a> and <a href="#privacy" class="lnk">Privacy policy</a></label><div class="err" id="sterr"></div>
    <button class="btn p blk" type="submit">Create account ${I('arrow', 'ar')}</button>
  </form>
  <div class="or"><span>Already a member?</span></div>
  <a class="btn o blk" href="#login">Sign in instead</a>`, 'signup');
}
function verify() {
  if (!S.pending) { location.hash = 'signup'; return '' }
  return authShell(`<a class="back" href="#signup">${I('left')} Edit details</a><div class="ahd"><div class="astep"><span class="on dn"><i>${I('check')}</i>Details</span><hr class="on"><span class="on"><i>2</i>Verify</span><hr><span><i>3</i>Done</span></div><div class="mailorb">${I('mail')}</div><h1 class="d">CHECK YOUR EMAIL</h1><p class="mut">We sent a 6-digit code to <b style="color:var(--ink)">${esc(S.pending.email)}</b>.</p></div>
  <form id="vf" novalidate class="af">${otp('vo')}<div class="err" id="voerr" style="text-align:center"></div>
  <button class="btn p blk" type="submit">Verify &amp; create account ${I('arrow', 'ar')}</button></form>
  <p class="resend">Didn’t get it? <button type="button" id="rs" disabled>Resend in <span>30</span>s</button></p>
  <p class="note ac">Preview: any 6 digits work. On the live site the code comes by email.</p>`, 'verify');
}
function forgot() {
  return authShell(`<a class="back" href="#login">${I('left')} Back to sign in</a><div class="ahd"><div class="mailorb">${I('key')}</div><h1 class="d">FORGOT PASSWORD?</h1><p class="mut">Enter your registered email and we’ll send you a 6-digit reset code.</p></div>
  <form id="ff" novalidate class="af"><div class="fld"><label for="fe">Registered email</label><div class="iw">${I('mail')}<input class="inp" id="fe" type="email" autocomplete="email" placeholder="you@example.com"></div><div class="err"></div></div>
  <button class="btn p blk" type="submit">Send reset code ${I('arrow', 'ar')}</button></form>`, 'forgot');
}
function reset() {
  if (!S.resetEmail) { location.hash = 'forgot'; return '' }
  return authShell(`<a class="back" href="#forgot">${I('left')} Change email</a><div id="rbox"><div class="ahd"><h1 class="d">RESET PASSWORD</h1><p class="mut">Enter the code sent to <b style="color:var(--ink)">${esc(S.resetEmail)}</b> and choose a new password.</p></div>
  <form id="rf" novalidate class="af"><div class="fld"><label>Reset code</label>${otp('ro')}<div class="err" id="roerr"></div></div>
  ${pwField('rp', 'New password', 'new-password', 1)}${pwField('rc', 'Confirm new password', 'new-password')}
  <button class="btn p blk" type="submit">Update password ${I('arrow', 'ar')}</button></form><p class="note ac">Preview: any 6 digits work here.</p></div>`, 'reset');
}
function otpWire(box) {
  const xs = $$('input', box);
  xs.forEach((x, i) => {
    x.addEventListener('input', () => { const d = x.value.replace(/\D/g, ''); if (d.length > 1) { d.slice(0, 6 - i).split('').forEach((c, k) => { xs[i + k].value = c; xs[i + k].classList.add('f') }); xs[Math.min(i + d.length, 5)].focus(); return } x.value = d; x.classList.toggle('f', !!d); if (d && xs[i + 1]) xs[i + 1].focus() });
    x.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !x.value && xs[i - 1]) { xs[i - 1].focus(); xs[i - 1].value = ''; xs[i - 1].classList.remove('f') } if (e.key === 'ArrowLeft' && xs[i - 1]) xs[i - 1].focus(); if (e.key === 'ArrowRight' && xs[i + 1]) xs[i + 1].focus() });
    x.addEventListener('paste', (e) => { const d = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); if (!d) return; e.preventDefault(); xs.forEach((y, k) => { y.value = d[k] || ''; y.classList.toggle('f', !!y.value) }); xs[Math.min(d.length, 5)].focus() });
  });
  return () => xs.map((x) => x.value).join('');
}
function meterWire(id) {
  const i = $('#' + id), m = $('#' + id + 'm'), r = $('#' + id + 'r');
  i.addEventListener('input', () => {
    const v = i.value, s = strength(v); m.hidden = !v; m.dataset.s = s; m.querySelector('span').textContent = ['Too short', 'Weak', 'Medium', 'Strong'][s];
    const ok = { len: v.length >= 8, up: /[A-Z]/.test(v), lo: /[a-z]/.test(v), num: /\d/.test(v), sp: /[@$!%*?&]/.test(v) };
    $$('li', r).forEach((li) => li.classList.toggle('ok', ok[li.dataset.k]));
  });
}
function authWire(mode) {
  $$('[data-peek]').forEach((b) => b.addEventListener('click', () => { const i = $('#' + b.dataset.peek); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.classList.toggle('on', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password') }));
  const v = (id) => $('#' + id).value.trim();
  const finish = (u, msg) => { S.user = u; persist(); acctUI(); toast(msg); const to = S.after || 'account'; S.after = ''; location.hash = to };
  if (mode === 'login') $('#lf').addEventListener('submit', (e) => { e.preventDefault(); const id = v('le'); const isMail = /^\S+@\S+\.\S+$/.test(id), isPh = /^[6-9]\d{9}$/.test(id.replace(/\s/g, '')); const oks = [field('le', isMail || isPh, 'Enter a valid email or 10-digit phone number'), field('lp', $('#lp').value.length > 0, 'Enter your password')]; if (oks.includes(false)) return; finish({ email: isMail ? id : id.replace(/\s/g, '') + '@phone', name: isMail ? id.split('@')[0] : 'Member', phone: isPh ? id.replace(/\s/g, '') : '' }, 'Welcome back!') });
  if (mode === 'signup') {
    meterWire('spw'); $('#sp').addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, '')));
    $('#sf').addEventListener('submit', (e) => { e.preventDefault(); const oks = [field('sn', v('sn').length > 1, 'Enter your full name'), field('se', /^\S+@\S+\.\S+$/.test(v('se')), 'Enter a valid email'), field('sp', /^[6-9]\d{9}$/.test(v('sp')), 'Enter a 10-digit mobile number'), field('spw', strongPw($('#spw').value), 'Use 8+ characters with uppercase, lowercase, a number and a special character')]; const t = $('#st').checked; $('#sterr').textContent = t ? '' : 'Please accept the terms to continue'; if (oks.includes(false) || !t) { $('.inp.bad')?.focus(); return } S.pending = { name: v('sn'), email: v('se'), phone: v('sp'), ref: v('sr').toUpperCase() }; location.hash = 'verify' });
  }
  if (mode === 'verify') {
    const get = otpWire($('#vo')); $('#vo input').focus();
    let n = 30; const rs = $('#rs'); const tm = setInterval(() => { if (!document.body.contains(rs)) return clearInterval(tm); n--; rs.querySelector('span').textContent = n; if (n <= 0) { clearInterval(tm); rs.disabled = false; rs.textContent = 'Resend code' } }, 1000);
    rs.addEventListener('click', () => { toast('Preview: a new code would be emailed now'); rs.disabled = true });
    $('#vf').addEventListener('submit', (e) => { e.preventDefault(); if (get().length < 6) { $('#voerr').textContent = 'Enter all 6 digits'; $('#vo').classList.remove('shake'); void $('#vo').offsetWidth; $('#vo').classList.add('shake'); return } const p = S.pending; S.pending = null; confetti(); finish({ name: p.name, email: p.email, phone: p.phone }, 'Account created — welcome to Ink Dapper!') });
  }
  if (mode === 'forgot') $('#ff').addEventListener('submit', (e) => { e.preventDefault(); if (!field('fe', /^\S+@\S+\.\S+$/.test(v('fe')), 'Enter a valid email')) return; S.resetEmail = v('fe'); toast('Preview: reset code would be sent now'); location.hash = 'reset' });
  if (mode === 'reset') {
    const get = otpWire($('#ro')); meterWire('rp'); $('#ro input').focus();
    $('#rf').addEventListener('submit', (e) => { e.preventDefault(); const c = get().length === 6; $('#roerr').textContent = c ? '' : 'Enter the 6-digit code'; const oks = [field('rp', strongPw($('#rp').value), 'Use 8+ characters with uppercase, lowercase, a number and a special character'), field('rc', $('#rc').value === $('#rp').value && !!$('#rc').value, 'Passwords don’t match')]; if (!c || oks.includes(false)) return; S.resetEmail = ''; $('#rbox').innerHTML = `<div class="adone"><svg class="chk" width="72" height="72" viewBox="0 0 32 32" fill="none" stroke="#4ade80" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="16" r="14" stroke="rgba(74,222,128,.3)"/><path d="m9 16.5 4.5 4.5L23 11.5"/></svg><h1 class="d">PASSWORD UPDATED</h1><p class="mut">You can now sign in with your new password.</p><a class="btn p blk" href="#login">Back to sign in ${I('arrow', 'ar')}</a></div>` });
  }
}

/* ---------- profile (account) with tabs ---------- */
const PTABS = [['overview', 'Overview', 'user'], ['edit', 'Edit profile', 'edit'], ['addresses', 'Addresses', 'pin'], ['security', 'Security', 'shield'], ['prefs', 'Preferences', 'bell']];
function account() {
  if (needLogin('account')) return '';
  const u = S.user;
  return `<section class="w ph"><div class="phd">${avatar('xl')}<div><span class="chip"><i></i>MEMBER</span><h1 class="d">HEY, ${esc((u.name || 'there').split(' ')[0].toUpperCase())}</h1><p class="mut" style="margin:0">${esc(u.email)}</p></div></div></section>
  <section class="w"><div class="ptabs seg" id="ptabs" role="tablist" aria-label="Profile sections"><span class="pill"></span>${PTABS.map(([k, t, ic]) => `<button role="tab" data-pt="${k}" class="${S.ptab === k ? 'on' : ''}" aria-selected="${S.ptab === k}">${I(ic)}${t}</button>`).join('')}</div></section>
  <section class="w" style="padding-bottom:64px"><div id="pbody" class="pbody"></div></section>`;
}
function ptab() {
  const u = S.user, b = $('#pbody'); if (!b) return;
  $$('#ptabs button').forEach((x) => { x.classList.toggle('on', x.dataset.pt === S.ptab); x.setAttribute('aria-selected', x.dataset.pt === S.ptab) }); pill($('#ptabs'));
  $('#ptabs .on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
  const os = allOrders();
  if (S.ptab === 'overview') {
    const o = os[0], seen = S.seen.map(byId).filter(Boolean);
    b.innerHTML = `<div class="pgrid">
      <div class="credit" data-r><div style="font-weight:700;display:flex;justify-content:space-between;align-items:center">Credit points <span class="cbadge">${I('gift')} Rewards</span></div><div class="d"><span data-count="${points()}">0</span></div><div style="font-weight:600">Worth ${rs(points())} off your next order</div></div>
      <div class="pstats" data-r style="--i:1">${[[os.length, 'Orders', '#orders'], [S.wish.size, 'Saved', '#wishlist'], [bagCount(), 'In bag', '#bag']].map(([n, t, h]) => `<a href="${h}"><b class="d">${n}</b><span>${t}</span></a>`).join('')}</div>
      <div class="box qa" data-r style="--i:2"><h2 class="d">QUICK ACTIONS</h2><div class="qgrid">${[['#orders', 'box', 'My orders', 'Track and manage'], ['#wishlist', 'heart', 'Wishlist', `${S.wish.size} saved`], ['#bag', 'bag', 'View bag', `${bagCount()} items`], ['#shop', 'grid', 'Shop now', 'New drops']].map(([h, ic, t, s]) => `<a href="${h}"><span class="mi">${I(ic)}</span><b>${t}</b><small>${s}</small></a>`).join('')}</div></div>
      <div class="box ref" data-r style="--i:3"><h2 class="d">REFER &amp; EARN</h2><p class="mut" style="margin:0">Share your code. When a friend places their first order, you both earn bonus credit points.</p><div class="refc"><span class="d" id="refc">${refCode()}</span><button class="btn o" id="copyRef">${I('copy')} Copy</button></div><div class="refst"><div><b class="d">0</b><span>Friends joined</span></div><div><b class="d">${REF_PTS}</b><span>Points per friend</span></div></div><a class="btn p blk" href="https://wa.me/?text=${encodeURIComponent('Shop Ink Dapper with my code ' + refCode() + ' and we both earn credit points: ' + LIVE)}">${I('chat')} Share on WhatsApp</a></div>
      ${o ? `<div class="box" data-r style="--i:4"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 class="d">LATEST ORDER</h2><a class="more" href="#orders">All orders ${I('arrow')}</a></div>${orderCard(o, 0, 1)}</div>` : ''}
      ${seen.length ? `<div class="pwide rsec" data-r>${sh('PICK UP WHERE YOU LEFT OFF', 'RECENTLY VIEWED', '', rnav('recently viewed'))}<div class="rail" tabindex="0" aria-label="Recently viewed">${seen.map(card).join('')}</div></div>` : ''}
      <button class="btn o" id="pOut" style="justify-self:start">${I('out')} Sign out</button>
    </div><p class="note">Credit points, the referral code and the two older orders are sample data in this preview.</p>`;
    $('#copyRef').addEventListener('click', async () => { try { await navigator.clipboard.writeText(refCode()); toast('Referral code copied') } catch { const r = document.createRange(); r.selectNodeContents($('#refc')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Code selected — copy it from here') } });
    $('#pOut').addEventListener('click', signOut);
  }
  if (S.ptab === 'edit') {
    b.innerHTML = `<form class="box pform" id="pef" novalidate><h2 class="d">EDIT PROFILE</h2>
      <div class="avup">${avatar('xl')}<div><b>Profile photo</b><div class="note">JPG or PNG, shown on your account.</div><div class="mua" style="margin-top:10px"><label class="btn o" for="avf">${I('camera')} Change photo</label><input type="file" id="avf" accept="image/*" hidden>${u.avatar ? `<button type="button" class="btn o" id="avx">Remove</button>` : ''}</div></div></div>
      <div class="fld"><label for="pn">Full name</label><input class="inp" id="pn" value="${esc(u.name || '')}" autocomplete="name"><div class="err"></div></div>
      <div class="row2"><div class="fld"><label for="pe">Email address</label><input class="inp" id="pe" value="${esc(u.email)}" readonly aria-readonly="true"><div class="note">Email can’t be changed</div></div>
      <div class="fld"><label for="pp">Phone number</label><div class="iw ph91"><span>+91</span><input class="inp" id="pp" type="tel" inputmode="numeric" maxlength="10" value="${esc(u.phone || '')}"></div><div class="err"></div></div></div>
      <button class="btn p" type="submit" style="justify-self:start">${I('check')} Save changes</button></form>`;
    $('#avf').addEventListener('change', (e) => { const f = e.target.files[0]; if (!f) return; if (!/^image\//.test(f.type)) { toast('Please select an image file', 0, 1); return } const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), s = Math.min(img.width, img.height); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160); S.user.avatar = c.toDataURL('image/jpeg', .85); persist(); acctUI(); ptab(); toast('Profile photo updated') }; img.src = r.result }; r.readAsDataURL(f) });
    $('#avx')?.addEventListener('click', () => { delete S.user.avatar; persist(); acctUI(); ptab(); toast('Photo removed') });
    $('#pp').addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, '')));
    $('#pef').addEventListener('submit', (e) => { e.preventDefault(); const n = $('#pn').value.trim(), p = $('#pp').value.trim(); const oks = [field('pn', n.length > 1, 'Name is required'), field('pp', !p || /^[6-9]\d{9}$/.test(p), 'Enter a 10-digit mobile number')]; if (oks.includes(false)) return; S.user.name = n; S.user.phone = p; persist(); acctUI(); toast('Profile saved'); route() });
  }
  if (S.ptab === 'addresses') {
    b.innerHTML = `<div class="box"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 class="d">SAVED ADDRESSES</h2><button class="btn p" id="addA">${I('plus')} Add address</button></div>
      ${S.addr.length ? `<div class="alist">${S.addr.map((a, i) => `<div class="acardx ${a.def ? 'def' : ''}"><div class="t"><span class="atype">${I(a.type === 'Work' ? 'brief' : a.type === 'Home' ? 'home' : 'pin')}${a.type}</span>${a.def ? '<span class="dbadge">Default</span>' : ''}</div><b>${esc(a.name)}</b><p>${esc(a.l1)}${a.l2 ? ', ' + esc(a.l2) : ''}<br>${esc(a.city)}, ${esc(a.state)} ${esc(a.pin)}</p><span class="note">+91 ${esc(a.phone)}</span><div class="aact"><button data-ae="${i}">${I('edit')} Edit</button>${a.def ? '' : `<button data-ad="${i}">${I('check')} Set default</button>`}<button data-ax="${i}" class="danger">${I('x')} Delete</button></div></div>`).join('')}</div>` : empty('pin', 'NO SAVED ADDRESSES YET', 'Add an address once and checkout becomes one tap.', 'Add your first address', '#account').replace('href="#account"', 'href="#account" id="addA2"')}</div>`;
    const open = (i) => addrSheet(i);
    $('#addA').addEventListener('click', () => open(-1)); $('#addA2')?.addEventListener('click', (e) => { e.preventDefault(); open(-1) });
    b.addEventListener('click', (e) => { const ed = e.target.closest('[data-ae]'), d = e.target.closest('[data-ad]'), x = e.target.closest('[data-ax]'); if (ed) open(+ed.dataset.ae); if (d) { S.addr.forEach((a, k) => (a.def = k === +d.dataset.ad)); save('addr', S.addr); ptab(); toast('Default address updated') } if (x) { const i = +x.dataset.ax; const was = S.addr[i].def; S.addr.splice(i, 1); if (was && S.addr[0]) S.addr[0].def = true; save('addr', S.addr); ptab(); toast('Address deleted') } }, { once: true });
  }
  if (S.ptab === 'security') {
    b.innerHTML = `<div class="pgrid2"><form class="box pform" id="psf" novalidate><h2 class="d">CHANGE PASSWORD</h2>${pwField('cp0', 'Current password', 'current-password')}${pwField('cp1', 'New password', 'new-password', 1)}${pwField('cp2', 'Confirm new password', 'new-password')}<button class="btn p" type="submit" style="justify-self:start">${I('key')} Update password</button></form>
      <div class="box"><h2 class="d">ACCOUNT SECURITY</h2>${[['shield', 'Password protected', 'Use a strong, unique password'], ['user', 'Signed in on this device', 'You can sign out any time'], ['lock', 'Secure payments', 'Card details are never stored by Ink Dapper']].map(([ic, t, s]) => `<div class="secl"><span class="mi">${I(ic)}</span><div><b>${t}</b><span>${s}</span></div>${I('check', 'okc')}</div>`).join('')}<button class="btn o" id="pOut2" style="justify-self:start">${I('out')} Sign out</button></div></div>`;
    $$('[data-peek]').forEach((x) => x.addEventListener('click', () => { const i = $('#' + x.dataset.peek); i.type = i.type === 'password' ? 'text' : 'password' }));
    meterWire('cp1');
    $('#psf').addEventListener('submit', (e) => { e.preventDefault(); const oks = [field('cp0', $('#cp0').value.length > 0, 'Enter your current password'), field('cp1', strongPw($('#cp1').value), 'Use 8+ characters with uppercase, lowercase, a number and a special character'), field('cp2', $('#cp2').value === $('#cp1').value && !!$('#cp2').value, 'Passwords don’t match')]; if (oks.includes(false)) return; e.target.reset(); $('#cp1m').hidden = true; toast('Preview: password would be updated now') });
    $('#pOut2').addEventListener('click', signOut);
  }
  if (S.ptab === 'prefs') {
    b.innerHTML = `<div class="box"><h2 class="d">NOTIFICATIONS</h2><p class="mut" style="margin:0">Choose what you want to hear about.</p>${[['ord', 'Orders & shipping', 'Order confirmations, shipping and delivery updates'], ['mkt', 'Offers & marketing', 'Discounts, sales and member-only offers'], ['prod', 'New drops', 'Be first to know when a new collection lands'], ['nl', 'Newsletter', 'Style notes and drop recaps, about twice a month'], ['sms', 'SMS alerts', 'Order and delivery updates by text'], ['pdrop', 'Price drops', 'When something you saved gets cheaper']].map(([k, t, s]) => `<label class="tgl"><div><b>${t}</b><span>${s}</span></div><input type="checkbox" data-pref="${k}" ${S.prefs[k] ? 'checked' : ''}><i></i></label>`).join('')}</div>`;
    $$('[data-pref]').forEach((c) => c.addEventListener('change', () => { S.prefs[c.dataset.pref] = c.checked; save('prefs', S.prefs); toast('Preferences saved') }));
  }
  b.classList.remove('swap'); void b.offsetWidth; b.classList.add('swap');
  reveal(); countUp(); railInit($('#pbody .rail'));
}
function addrSheet(i) {
  const a = i >= 0 ? S.addr[i] : { type: 'Home', name: S.user.name || '', phone: S.user.phone || '', l1: '', l2: '', city: '', state: 'Tamil Nadu', pin: '', def: !S.addr.length };
  sheet(`<h2 class="d">${i >= 0 ? 'EDIT ADDRESS' : 'NEW ADDRESS'}</h2><form id="af" novalidate style="display:grid;gap:14px;margin-top:14px">
    <div class="fld"><label>Address type</label><div class="seg3">${['Home', 'Work', 'Other'].map((t) => `<label><input type="radio" name="at" value="${t}" ${a.type === t ? 'checked' : ''}><span>${I(t === 'Work' ? 'brief' : t === 'Home' ? 'home' : 'pin')}${t}</span></label>`).join('')}</div></div>
    <div class="row2"><div class="fld"><label for="an">Full name</label><input class="inp" id="an" value="${esc(a.name)}" autocomplete="name"><div class="err"></div></div><div class="fld"><label for="aph">Phone</label><input class="inp" id="aph" type="tel" inputmode="numeric" maxlength="10" value="${esc(a.phone)}"><div class="err"></div></div></div>
    <div class="fld"><label for="al1">Address line 1</label><input class="inp" id="al1" value="${esc(a.l1)}" placeholder="House no, street" autocomplete="address-line1"><div class="err"></div></div>
    <div class="fld"><label for="al2">Address line 2 <span class="note">(optional)</span></label><input class="inp" id="al2" value="${esc(a.l2)}" placeholder="Area, landmark" autocomplete="address-line2"><div class="err"></div></div>
    <div class="row2"><div class="fld"><label for="acy">City</label><input class="inp" id="acy" value="${esc(a.city)}" autocomplete="address-level2"><div class="err"></div></div><div class="fld"><label for="apn">PIN code</label><input class="inp" id="apn" inputmode="numeric" maxlength="6" value="${esc(a.pin)}" autocomplete="postal-code"><div class="err"></div></div></div>
    <div class="fld"><label for="ast">State</label><input class="inp" id="ast" value="${esc(a.state)}" autocomplete="address-level1"><div class="err"></div></div>
    <label class="tgl" style="padding:4px 0"><div><b>Set as default address</b><span>Used first at checkout</span></div><input type="checkbox" id="adf" ${a.def ? 'checked' : ''}><i></i></label>
    <button class="btn p blk" type="submit">${I('check')} Save address</button></form>`);
  ['aph', 'apn'].forEach((id) => $('#' + id).addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, ''))));
  $('#af').addEventListener('submit', (e) => {
    e.preventDefault(); const v = (id) => $('#' + id).value.trim();
    const oks = [field('an', v('an').length > 1, 'Enter a name'), field('aph', /^[6-9]\d{9}$/.test(v('aph')), 'Enter a 10-digit mobile number'), field('al1', v('al1').length > 3, 'Enter the address'), field('acy', v('acy').length > 1, 'Enter the city'), field('apn', /^\d{6}$/.test(v('apn')), 'Enter a 6-digit PIN'), field('ast', v('ast').length > 1, 'Enter the state')];
    if (oks.includes(false)) return;
    const n = { type: $('input[name="at"]:checked').value, name: v('an'), phone: v('aph'), l1: v('al1'), l2: v('al2'), city: v('acy'), pin: v('apn'), state: v('ast'), def: $('#adf').checked || !S.addr.length };
    if (n.def) S.addr.forEach((x) => (x.def = false));
    if (i >= 0) S.addr[i] = n; else S.addr.push(n);
    if (!S.addr.some((x) => x.def)) S.addr[0].def = true;
    save('addr', S.addr); closeAll(); ptab(); toast('Address saved');
  });
}

/* ---------- orders ---------- */
function orderCard(o, i, compact) {
  const tot = oTotal(o);
  return `<article class="ord" ${compact ? '' : `data-r style="--i:${i}"`}>
    <div class="t"><div><b>${o.id}</b><div class="note">${o.date}${o.sample ? ' · sample' : ''}</div></div>${oBadge(o)}</div>
    ${o.items.map((l) => { const p = byId(l.id); return `<a class="mini" href="#p-${p.id}"><img src="${im(p.id)}" alt="" loading="lazy"><div>${esc(p.name)}<br><span class="note">Size ${l.s} · Qty ${l.q}</span></div><b>${rs(p.price * l.q)}</b></a>` }).join('')}
    ${compact ? '' : `${oInfo(o)}`}
    ${tracker(o, 1)}
    ${compact ? `<a class="more" href="#order-${o.id}" style="justify-self:start">View details ${I('arrow')}</a>` : ''}${!compact && oAct(o) ? `<div class="odnote">${I('undo')}<div><b>${oAct(o).k === 'cancel' ? 'Cancellation' : 'Return'} requested</b><span>${esc(oAct(o).r)}</span></div></div>` : ''}${compact ? '' : `<details class="bill"><summary>${I('file')} Bill details ${I('plus')}</summary><div class="bd"><div class="r"><span>Order ID</span><b>${o.id}</b></div><div class="r"><span>Order date</span><b>${o.date}</b></div><div class="r"><span>Payment method</span><b>${o.pay}</b></div><div class="r"><span>Status</span><b>${STEPS[o.st]}</b></div><div class="r"><span>Subtotal</span><b>${rs(tot)}</b></div><div class="r"><span>Delivery</span><b>${/cash|cod/i.test(o.pay) ? rs(COD_FEE) : 'Free'}</b></div><div class="r tot"><span>Total</span><span>${rs(tot)}</span></div></div></details>
    <div class="oact"><a class="btn o" href="#order-${o.id}">${I('file')} View details</a><button class="btn o" data-track="${o.id}">${I('refresh')} Track</button>${oActions(o)}<a class="btn o" href="#chat">${I('chat')} Need help?</a><button class="btn p" data-again="${o.id}">${I('bag')} Buy again</button></div>`}
  </article>`;
}
function orders() {
  if (needLogin('orders')) return '';
  const os = allOrders(), dl = os.filter((o) => o.st === 4).length;
  return `${pageHead(['<a href="#account">Account</a>', '<span>Orders</span>'], 'MY <span class="grad">ORDERS</span>', 'Live tracking for every order, from packing to your doorstep.')}
  <section class="w"><div class="ostats">${[[os.length, 'Total orders', 'box'], [dl, 'Delivered', 'check'], [os.length - dl, 'In progress', 'truck']].map(([n, t, ic], i) => `<div data-r style="--i:${i}"><span class="mi">${I(ic)}</span><b class="d"><span data-count="${n}">0</span></b><span>${t}</span></div>`).join('')}</div>
  <div class="chips" id="ochips" role="group" aria-label="Filter orders" style="margin:22px 0 16px">${[['all', 'All orders'], ['prog', 'In progress'], ['done', 'Delivered']].map(([k, t]) => `<button class="fchip ${S.otab === k ? 'on' : ''}" data-ot="${k}" aria-pressed="${S.otab === k}">${t}</button>`).join('')}</div>
  <div class="olist" id="olist"></div><p class="note">Orders marked “sample” are example data in this preview. Orders you place here show up at the top.</p></section><div style="height:56px"></div>`;
}
function olist() {
  const xs = allOrders().filter((o) => S.otab === 'all' || (S.otab === 'done' ? o.st === 4 : o.st < 4));
  $('#olist').innerHTML = xs.length ? xs.map((o, i) => orderCard(o, i)).join('') : empty('box', 'NO ORDERS HERE', 'Nothing in this filter yet.', 'Explore products', '#shop');
  $$('#ochips [data-ot]').forEach((b) => { b.classList.toggle('on', b.dataset.ot === S.otab); b.setAttribute('aria-pressed', b.dataset.ot === S.otab) });
  reveal();
}

/* ---------- journal ---------- */
function journal() {
  const [f, ...rest] = BLOG;
  return `${pageHead(['<span>Journal</span>'], 'THE <span class="grad">JOURNAL</span>', 'Style guides, custom tee tips and streetwear culture from Ink Dapper.')}
  <section class="w" style="padding-bottom:64px">
    ${f ? `<a class="jfeat" href="#post-${f.slug}" data-r><img src="${bimg(f)}" style="${bpos(f)}" alt="" loading="lazy"><div><span class="chip"><i></i>${esc(f.cat.toUpperCase())}</span><h2 class="d">${esc(f.title)}</h2><p>${esc(f.ex)}</p><span class="more">Read · ${f.mins} min ${I('arrow')}</span></div></a>` : ''}
    <div class="jgrid">${rest.map((b, i) => `<a class="jc" href="#post-${b.slug}" data-r style="--i:${i % 6}"><div class="ji"><img src="${bimg(b)}" style="${bpos(b)}" alt="" loading="lazy"><span class="jcat">${esc(b.cat)}</span></div><div class="jb"><h3>${esc(b.title)}</h3><p>${esc(b.ex)}</p><span class="note">${b.mins} min read</span></div></a>`).join('')}</div>
  </section>`;
}
function post(slug) {
  const b = BLOG.find((x) => x.slug === slug);
  if (!b) return notfound();
  const rel = BLOG.filter((x) => x !== b).slice(0, 3);
  return `<article class="w post"><div class="ph">${crumb('<a href="#journal">Journal</a>', `<span>${esc(b.cat)}</span>`)}<span class="chip" style="margin-top:14px"><i></i>${esc(b.cat.toUpperCase())} · ${b.mins} MIN READ</span><h1 class="d">${esc(b.title)}</h1></div>
  <div class="phero"><img src="${bimg(b)}" style="${bpos(b)}" alt="" fetchpriority="high"></div>
  <div class="pbody2"><p class="lead">${esc(b.intro)}</p>${(b.sections || []).map((s) => `<h2 class="d">${esc(s.h2)}</h2>${(s.paras || []).map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')}
  ${(b.faq || []).length ? `<h2 class="d">FAQ</h2><div class="acc">${b.faq.map((q) => `<details><summary>${esc(q.q)} ${I('plus')}</summary><div class="ac">${esc(q.a)}</div></details>`).join('')}</div>` : ''}
  ${b.cta ? `<div class="pcta"><b>Ready when you are</b><a class="btn p" href="${ctaHref(b.cta.to)}">${esc(b.cta.text)} ${I('arrow', 'ar')}</a></div>` : ''}</div>
  <div style="padding-block:56px">${sh('KEEP READING', 'MORE FROM THE JOURNAL', '')}<div class="jgrid">${rel.map((r, i) => `<a class="jc" href="#post-${r.slug}" data-r style="--i:${i}"><div class="ji"><img src="${bimg(r)}" style="${bpos(r)}" alt="" loading="lazy"><span class="jcat">${esc(r.cat)}</span></div><div class="jb"><h3>${esc(r.title)}</h3><span class="note">${r.mins} min read</span></div></a>`).join('')}</div></div></article>`;
}

/* ---------- bulk orders ---------- */
function bulk() {
  return `${pageHead(['<span>Bulk orders</span>'], 'ORDER IN BULK, <span class="grad">SAVE BIG</span>', 'Matching tees for your college, company or crew — your design, all sizes S to XXL, delivered across India.')}
  <section class="w"><div class="why">${[['users', 'Colleges & fests', 'Department tees, hostel merch, cultural & sports teams.'], ['brief', 'Companies & startups', 'Branded tees for teams, events and corporate gifting.'], ['gift', 'Events & groups', 'Reunions, weddings, trips and community drives.']].map(([ic, t, d], i) => `<div class="wc" data-r style="--i:${i}"><div><div class="top"><span class="ic">${I(ic)}</span><span class="big">0${i + 1}</span></div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}</div></section>
  <section class="w" style="padding-block:28px 64px"><div class="two">
    <form class="box" id="bf" novalidate><h2 class="d">GET A FREE QUOTE</h2>
      <div class="row2"><div class="fld"><label for="bn">Your name *</label><input class="inp" id="bn" autocomplete="name"><div class="err"></div></div><div class="fld"><label for="bp">Phone / WhatsApp *</label><input class="inp" id="bp" type="tel" inputmode="numeric" maxlength="10"><div class="err"></div></div></div>
      <div class="row2"><div class="fld"><label for="be">Email</label><input class="inp" id="be" type="email" autocomplete="email"><div class="err"></div></div><div class="fld"><label for="bo">College / company</label><input class="inp" id="bo"><div class="err"></div></div></div>
      <div class="row2"><div class="fld"><label for="bq">Quantity (min 20) *</label><input class="inp" id="bq" type="number" min="20" inputmode="numeric"><div class="err"></div></div><div class="fld"><label for="bt">Product</label><select class="inp" id="bt">${['Oversized T-shirt', 'Acid Wash Tee', 'Solid T-shirt', 'Custom Printed Tee', 'Not sure yet'].map((x) => `<option>${x}</option>`).join('')}</select></div></div>
      <div class="fld"><label for="bm">Design idea, colours, deadline</label><textarea class="inp" id="bm" placeholder="Tell us about your logo, colours and when you need them"></textarea></div>
      <button class="btn p" type="submit" style="justify-self:start">Request my quote ${I('arrow', 'ar')}</button><div id="bok"></div></form>
    <div style="display:grid;gap:16px">
      <a class="wabox" href="https://wa.me/919994005696?text=${encodeURIComponent('Hi Ink Dapper, I want a bulk order quote.')}"><span class="mi">${I('chat')}</span><div><b>Prefer WhatsApp?</b><span>Chat with our team directly for the fastest quote. Share your quantity, design and deadline.</span></div>${I('arrow')}</a>
      <div class="box"><h2 class="d">WHY BULK WITH US</h2>${['Better per-piece pricing as quantity grows', 'Your logo, artwork or AI-generated design', 'All sizes S–XXL, multiple colours', 'Pan-India delivery from Vellore, Tamil Nadu'].map((t) => `<div class="secl"><span class="mi">${I('check')}</span><div><b style="font-weight:600">${t}</b></div></div>`).join('')}</div>
    </div></div></section>`;
}
function bulkWire() {
  $('#bp').addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, '')));
  $('#bf').addEventListener('submit', (e) => {
    e.preventDefault(); const v = (id) => $('#' + id).value.trim();
    const oks = [field('bn', v('bn').length > 1, 'Enter your name'), field('bp', /^[6-9]\d{9}$/.test(v('bp')), 'Enter a 10-digit number'), field('be', !v('be') || /^\S+@\S+\.\S+$/.test(v('be')), 'Enter a valid email'), field('bq', +v('bq') >= 20, 'Minimum 20 pieces')];
    if (oks.includes(false)) return;
    const msg = `Hi Ink Dapper, bulk quote please.\nName: ${v('bn')}\nPhone: ${v('bp')}\nOrganisation: ${v('bo') || '-'}\nQuantity: ${v('bq')}\nProduct: ${v('bt')}\nDetails: ${v('bm') || '-'}`;
    $('#bok').innerHTML = `<div class="okbox">${I('check')}<div><b>Details ready</b><span>Preview: this form doesn’t send anything. Tap below to send the same details on WhatsApp.</span><a class="btn o" style="margin-top:10px" href="https://wa.me/919994005696?text=${encodeURIComponent(msg)}">${I('chat')} Send on WhatsApp</a></div></div>`;
  });
}

/* ---------- live chat (preview assistant) ---------- */
const FAQ = [
  [/track|status|where.*order|order id/i, 'You can see live status for every order in <a href="#orders">My Orders</a> — placed, packed, shipped, out for delivery and delivered. Once shipped, the tracking number also comes by email.', [['My orders', '#orders']]],
  [/ship|deliver|how long|days/i, 'Orders are processed within <b>2–3 business days</b> after payment. We ship across India, and shipping is free on orders above ₹999.', [['Shipping policy', '#shipping']]],
  [/return|refund|exchange|cancel/i, 'You can cancel before your order ships. Defective or wrong items: contact us within 2–3 days of delivery with photos and we’ll refund or replace. Custom prints can’t be returned unless defective.', [['Refund policy', '#refund']]],
  [/size|fit|xl|small|large/i, 'All tees come in <b>S, M, L, XL and XXL</b> with a relaxed oversized fit and drop shoulder. If you like a regular fit, go one size down.', [['Shop tees', '#shop']]],
  [/contact|support|call|phone|email|whatsapp|human/i, 'Reach the team on WhatsApp or call <b>+91 99940 05696</b>, or email <b>support@inkdapper.com</b>. Store hours: Mon–Sat 10 AM–8 PM, Sun 11 AM–6 PM.', [['WhatsApp us', 'https://wa.me/919994005696'], ['Contact page', '#contact']]],
  [/account|profile|password|login|sign/i, 'Manage your name, photo, addresses, password and notifications from <a href="#account">your profile</a>. Forgot your password? Reset it with a code sent to your email.', [['My profile', '#account'], ['Reset password', '#forgot']]],
  [/custom|design|ai|print|logo/i, 'Describe any idea in the AI Designer and we print it on a premium tee from ₹699 — or upload your own artwork in the Custom studio.', [['AI Designer', '#ai'], ['Bulk orders', '#bulk']]],
  [/pay|cod|cash|upi|card|razorpay/i, 'We accept UPI, cards and netbanking through Razorpay, plus Cash on Delivery.', [['Start shopping', '#shop']]]
];
const CHATCATS = [['box', 'Orders & tracking', 'How do I track my order?'], ['grid', 'Products & sizes', 'What sizes do you offer?'], ['truck', 'Shipping & delivery', 'What are your shipping options?'], ['undo', 'Returns & refunds', 'How do I return an item?'], ['head', 'Contact support', 'How can I contact support?'], ['user', 'Account & profile', 'How do I change my password?']];
function chat() {
  return `<section class="w chatw"><div class="chat">
    <div class="chh"><span class="botav">${I('sparkle')}<i></i></span><div><b>Ink Dapper Assistant</b><span><i class="live"></i>Online · replies instantly</span></div><a class="ib" href="https://wa.me/919994005696" aria-label="Chat on WhatsApp">${I('chat')}</a></div>
    <div class="chb" id="chb" aria-live="polite">
      <div class="msg bot">Hello! 👋 I’m the Ink Dapper assistant. Ask me about orders, sizes, shipping or returns — or pick a topic below.</div>
      <div class="ccats">${CHATCATS.map(([ic, t, q], i) => `<button data-q="${esc(q)}" style="--i:${i}"><span class="mi">${I(ic)}</span><b>${t}</b></button>`).join('')}</div>
    </div>
    <form class="chf" id="chf"><label for="chi" class="sr">Message</label><input id="chi" class="inp" placeholder="Type your question…" autocomplete="off"><button class="btn p" type="submit" aria-label="Send">${I('send')}</button></form>
  </div><p class="note" style="text-align:center">Preview assistant — answers come from the store’s own policies. The live chatbot can also look up your real orders.</p></section>`;
}
function chatWire() {
  const b = $('#chb');
  const add = (html, who) => { const m = document.createElement('div'); m.className = 'msg ' + who; m.innerHTML = html; b.appendChild(m); b.scrollTo({ top: b.scrollHeight, behavior: reduce ? 'auto' : 'smooth' }); return m };
  const ask = (q) => {
    if (!q.trim()) return;
    add(esc(q), 'me'); const t = add('<span class="dots3"><i></i><i></i><i></i></span>', 'bot typing');
    const hit = FAQ.find(([re]) => re.test(q));
    setTimeout(() => { t.remove(); add(hit ? hit[1] + `<div class="qr">${hit[2].map(([l, h]) => `<a href="${h}">${l}</a>`).join('')}</div>` : 'I’m not sure about that one. Our team can help on WhatsApp or by phone.<div class="qr"><a href="https://wa.me/919994005696">WhatsApp us</a><a href="#contact">Contact page</a></div>', 'bot'); add(`<div class="qr">${['Track my order', 'Shipping time', 'Return an item', 'Sizes'].map((x) => `<button data-q="${x}">${x}</button>`).join('')}</div>`, 'sugg') }, reduce ? 50 : 700);
  };
  b.addEventListener('click', (e) => { const q = e.target.closest('[data-q]'); if (q) { $$('.sugg', b).forEach((s) => s.remove()); ask(q.dataset.q) } });
  $('#chf').addEventListener('submit', (e) => { e.preventDefault(); const i = $('#chi'); $$('.sugg', b).forEach((s) => s.remove()); ask(i.value); i.value = '' });
}

/* ---------- parity: reviews, order details, checkout extras ---------- */
const COUPONS = {
  WELCOME20: { t: 'pct', v: 20, min: 500, max: 200, d: '20% off above ₹500 · up to ₹200' },
  SAVE10: { t: 'pct', v: 10, min: 300, max: 100, d: '10% off above ₹300 · up to ₹100' },
  FIRST50: { t: 'flat', v: 50, min: 200, max: 50, d: 'Flat ₹50 off above ₹200' }
};
const COLN = { blue: 'Blue', bacid: 'Black', green: 'Green', caramel: 'Brown', beige: 'Beige', white: 'White', mustard: 'Yellow', bsolid: 'Black', maroon: 'Maroon', kaalam: 'Black', mcustom: 'Maroon', bcustom: 'Black' };
const COLHEX = { Black: '#1b1b1e', White: '#f2efe8', Beige: '#dccbb0', Brown: '#b98455', Yellow: '#e3a52a', Green: '#8aa58a', Blue: '#7d97c4', Maroon: '#6e2030' };
const colOf = (p) => p.col || COLN[p.id] || 'Black';
const FEAT = ['kaalam', 'blue', 'maroon', 'white', 'green', 'bcustom'];
const REF_PTS = 100;
const RS_CANCEL = ['Ordered by mistake', 'Need to change size or address', 'Found a better price', 'Delivery is taking too long', 'Other'];
const RS_RETURN = ['Size doesn’t fit', 'Item is damaged or defective', 'Looks different from the photos', 'Received the wrong item', 'Other'];
const FITS = ['Runs small', 'True to size', 'Runs large'];

/* reviews — only real reviews written by shoppers, never seeded */
let RVX = null, RVN = -1;
const revIdx = () => { if (RVN !== S.rev.length) { RVX = {}; S.rev.forEach((r) => (RVX[r.pid] = RVX[r.pid] || []).push(r)); RVN = S.rev.length } return RVX };
const revOf = (pid) => (pid ? revIdx()[pid] || [] : S.rev);
const rStats = (xs) => { const n = xs.length, avg = n ? xs.reduce((a, r) => a + r.st, 0) / n : 0; return { n, avg, by: [5, 4, 3, 2, 1].map((k) => xs.filter((r) => r.st === k).length) } };
const stars = (v, cls = '') => `<span class="stars ${cls}" role="img" aria-label="${(+v).toFixed(1)} out of 5 stars">${[1, 2, 3, 4, 5].map((i) => `<i style="--f:${Math.max(0, Math.min(1, v - i + 1)) * 100}%"></i>`).join('')}</span>`;
const cardRt = (p) => { const s = rStats(revOf(p.id)); return s.n ? `<div class="pc-rt">${stars(s.avg)}<span>${s.avg.toFixed(1)} <em>(${s.n})</em></span></div>` : '' };
const bought = (pid) => S.placed.some((o) => o.items.some((l) => l.id === pid));
const ago = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const rel = (t) => { const d = Math.floor((Date.now() - t) / 864e5); return d < 1 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? d + ' days ago' : d < 30 ? Math.floor(d / 7) + ' wk ago' : ago(t) };
const fitTop = (xs) => { const m = {}; xs.forEach((r) => r.fit && (m[r.fit] = (m[r.fit] || 0) + 1)); const e = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return e ? e[0] : '' };
const rWord = (v) => (v >= 4.5 ? 'Excellent' : v >= 4 ? 'Very good' : v >= 3 ? 'Good' : v >= 2 ? 'Fair' : 'Poor');
function revCard(r, showP) {
  const p = byId(r.pid), mine = S.user && r.by === (S.user.email || S.user.phone), h = S.help[r.id];
  return `<article class="rvc" data-r>
    <header class="rvh"><span class="rva">${esc((r.name || '?').charAt(0).toUpperCase())}</span><div class="rvwho"><b>${esc(r.name)}</b><span>${r.ver ? `<em class="vb">${I('check')}Verified buyer</em>` : 'Customer'}<i>·</i>${rel(r.at)}</span></div><div class="rvst">${stars(r.st)}<b>${r.st}.0</b></div></header>
    ${r.t ? `<h4>${esc(r.t)}</h4>` : ''}<p class="rvx">${esc(r.x)}</p>
    ${r.fit || r.sz ? `<div class="rvtags">${r.fit ? `<span>${I('shirt')}${esc(r.fit)}</span>` : ''}${r.sz ? `<span>${I('check')}Bought size ${esc(r.sz)}</span>` : ''}</div>` : ''}
    ${r.ph && r.ph.length ? `<div class="rvph">${r.ph.map((s, i) => `<button data-rph="${r.id}" data-i="${i}" aria-label="Open review photo ${i + 1}"><img src="${s}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    ${showP && p ? `<a class="rvp" href="#p-${p.id}"><img src="${im(p.id)}" alt="" loading="lazy"><div><small>Reviewed product</small><span>${esc(p.name)}</span></div>${I('arrow')}</a>` : ''}
    <footer class="rvfoot"><button class="rvhelp ${h ? 'on' : ''}" data-rhelp="${r.id}" aria-pressed="${!!h}">${I('thumb')}<span>${h ? 'You found this helpful' : 'Helpful?'}</span></button>${mine ? `<button class="rvdel" data-rdel="${r.id}">${I('x')}Delete</button>` : ''}</footer>
  </article>`;
}
function revSummary(xs, pid) {
  const s = rStats(xs), rec = s.n ? Math.round((xs.filter((r) => r.st >= 4).length / s.n) * 100) : 0, ph = xs.reduce((a, r) => a + (r.ph ? r.ph.length : 0), 0), ft = fitTop(xs);
  return `<div class="rvsum">
    <div class="rvtop"><div class="rvring" style="--p:${(s.avg / 5) * 100}"><b class="d">${s.n ? s.avg.toFixed(1) : '0.0'}</b><span>of 5</span></div>
      <div class="rvmeta">${stars(s.avg, 'lg')}<b>${s.n ? rWord(s.avg) : 'No ratings yet'}</b><span>${s.n ? `${s.n} ${s.n === 1 ? 'rating' : 'ratings'} from customers` : 'Be the first to rate it'}</span></div></div>
    <div class="rvbars">${s.by.map((c, i) => { const k = 5 - i, pc = s.n ? Math.round((c / s.n) * 100) : 0; return `<button class="rvbar" data-rvf="${k}" ${c ? '' : 'disabled'} aria-label="${k} star: ${c} ${c === 1 ? 'review' : 'reviews'}"><span class="rvk">${k}<i class="st1"></i></span><i class="rvtr"><b style="width:${pc}%"></b></i><em>${pc}%</em></button>` }).join('')}</div>
    ${s.n ? `<div class="rvhl"><div><b>${rec}%</b><span>recommend</span></div><div><b>${ft ? esc({ 'True to size': 'True size', 'Runs small': 'Small', 'Runs large': 'Large' }[ft] || ft) : '—'}</b><span>fit says most</span></div><div><b>${ph}</b><span>photos</span></div></div>` : ''}
    <button class="rvcta" data-wrev="${pid || ''}"><span class="rvcta-i">${I('edit')}</span><span class="rvcta-t"><b>Write a review</b><small>Share fit, feel &amp; photos</small></span>${I('arrow')}</button>
  </div>`;
}
function pickSheet() {
  const ids = S.placed.flatMap((o) => o.items.map((l) => l.id)).concat(P.map((p) => p.id)).filter((v, i, a) => a.indexOf(v) === i && !/^(zz|cx-)/.test(v)).slice(0, 24);
  sheet(`<h2 class="d">WHICH TEE?</h2><p class="mut" style="margin:0 0 14px">Pick the product you want to review.</p><div class="pick">${ids.map(byId).filter(Boolean).map((p) => `<button data-wrev="${p.id}"><img src="${im(p.id)}" alt="" loading="lazy"><span>${esc(p.name)}</span>${bought(p.id) ? '<em>Bought</em>' : ''}</button>`).join('')}</div>`);
}
function pdpReviews(p) {
  const xs = revOf(p.id).slice().sort((a, b) => b.at - a.at), phs = xs.flatMap((r) => (r.ph || []).map((s, i) => [r.id, i, s]));
  return `<div class="rvs" id="reviews">${sh('CUSTOMER REVIEWS', 'RATINGS &amp; REVIEWS', xs.length ? 'Straight from people who bought it.' : '', xs.length ? `<a class="more" href="#reviews-${p.id}">${xs.length === 1 ? 'Open review page' : `All ${xs.length} reviews`} ${I('arrow')}</a>` : '')}
    ${xs.length ? `<div class="rvg">${revSummary(xs, p.id)}<div class="rvl">
      ${phs.length ? `<div class="rvstrip" aria-label="Customer photos">${phs.slice(0, 12).map(([id, i, s]) => `<button data-rph="${id}" data-i="${i}"><img src="${s}" alt="Customer photo" loading="lazy"></button>`).join('')}</div>` : ''}
      ${xs.slice(0, 3).map((r) => revCard(r)).join('')}
      ${xs.length > 3 ? `<a class="btn o blk" href="#reviews-${p.id}">See all ${xs.length} reviews ${I('arrow', 'ar')}</a>` : ''}</div></div>`
    : `<div class="rvempty"><div class="orb">${I('star')}</div><div><h3 class="d">NO REVIEWS YET</h3><p class="mut">Bought this tee? Tell people how it fits and feels — your review helps the next person pick the right size.</p></div><button class="btn p" data-wrev="${p.id}">${I('edit')} Write the first review</button></div>`}
  </div>`;
}
const RV = { f: 'all', s: 'new', p: '' };
function reviewsPage(pid) {
  const p = pid ? byId(pid) : null;
  if (pid && !p) return notfound();
  RV.f = 'all'; RV.p = pid || '';
  const xs = revOf(pid);
  return `${pageHead(p ? [`<a href="#p-${p.id}">${esc(p.name)}</a>`, '<span>Reviews</span>'] : ['<span>Reviews</span>'], 'CUSTOMER <span class="grad">REVIEWS</span>', p ? `What buyers say about ${esc(p.name)}.` : 'Honest words from people wearing Ink Dapper.')}
  <section class="w" style="padding-bottom:64px">${p ? `<a class="rvhero" href="#p-${p.id}"><img src="${im(p.id)}" alt=""><div><span class="lab">${p.label}</span><b>${esc(p.name)}</b><span>${rs(p.price)}</span></div>${I('arrow')}</a>` : ''}
  <div class="rvg">${revSummary(xs, pid)}<div class="rvl">
    <div class="rvtools"><div class="rvchips" id="rvchips" role="group" aria-label="Filter reviews">${[['all', 'All'], ['5', '5'], ['4', '4'], ['3', '3'], ['2', '2'], ['1', '1'], ['ph', 'Photos']].map(([k, t]) => `<button class="rvch" data-rvf="${k}" aria-pressed="false">${/^\d$/.test(k) ? `${t}<i class="st1"></i>` : k === 'ph' ? I('camera') + t : t}<em>0</em></button>`).join('')}</div>
    <div class="rvsel"><label class="psel"><span class="sr">Sort reviews</span>${I('sort')}<select id="rvs"><option value="new">Newest first</option><option value="hi">Highest rated</option><option value="lo">Lowest rated</option></select>${I('down')}</label>${p ? '' : `<label class="psel"><span class="sr">Product</span>${I('shirt')}<select id="rvp"><option value="">All products</option>${P.filter((x) => !x.id.startsWith('zz')).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>${I('down')}</label>`}</div></div>
    <div id="rvlist" class="rvlist"></div></div></div></section>`;
}
function rvList() {
  const box = $('#rvlist'); if (!box) return;
  let xs = revOf(RV.p);
  if (RV.f === 'ph') xs = xs.filter((r) => r.ph && r.ph.length); else if (RV.f !== 'all') xs = xs.filter((r) => r.st === +RV.f);
  xs = xs.slice().sort((a, b) => (RV.s === 'hi' ? b.st - a.st || b.at - a.at : RV.s === 'lo' ? a.st - b.st || b.at - a.at : b.at - a.at));
  const all = revOf(RV.p); $$('#rvchips [data-rvf]').forEach((b) => { const k = b.dataset.rvf, n = k === 'all' ? all.length : k === 'ph' ? all.filter((r) => r.ph && r.ph.length).length : all.filter((r) => r.st === +k).length; b.querySelector('em').textContent = n; b.disabled = !n && k !== 'all'; b.classList.toggle('on', k === RV.f); b.setAttribute('aria-pressed', k === RV.f) });
  box.innerHTML = xs.length ? xs.map((r) => revCard(r, !RV.p)).join('') : S.rev.length && revOf(RV.p).length ? `<div class="rvnone">${I('search')}<span>No reviews match this filter.</span></div>` : `<div class="rvempty"><div class="orb">${I('star')}</div><div><h3 class="d">NO REVIEWS YET</h3><p class="mut">Reviews appear here as customers write them. We never add made-up reviews.</p></div>${RV.p ? `<button class="btn p" data-wrev="${RV.p}">${I('edit')} Write the first review</button>` : '<a class="btn p" href="#shop">Find your tee</a>'}</div>`;
  reveal();
}
function rvWire() {
  rvList();
  $('#rvs')?.addEventListener('change', (e) => { RV.s = e.target.value; rvList() });
  $('#rvp')?.addEventListener('change', (e) => { RV.p = e.target.value; RV.f = 'all'; rvList() });
}
function revSheet(pid) {
  const p = byId(pid);
  if (!p) { pickSheet(); return }
  if (!S.user) { S.after = 'p-' + pid; toast('Sign in to write a review'); location.hash = 'login'; return }
  let st = 0, fit = '', ph = [];
  sheet(`<form id="rvF" class="rvform" novalidate><h2 class="d">WRITE A REVIEW</h2>
    <div class="rvfp"><img src="${im(p.id)}" alt=""><div><b>${esc(p.name)}</b><span class="note">${bought(p.id) ? `${I('check')} You bought this — your review gets a Verified buyer badge` : 'Reviews from buyers get a Verified buyer badge'}</span></div></div>
    <div class="fld"><label>Your rating</label><div class="rvpick" id="rvpick" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((i) => `<button type="button" role="radio" aria-checked="false" data-st="${i}" aria-label="${i} star${i > 1 ? 's' : ''}">${I('star')}</button>`).join('')}<span id="rvsl" class="note">Tap a star</span></div><div class="err" id="rvse"></div></div>
    <div class="fld"><label>How does it fit? <span class="note">(optional)</span></label><div class="chips" id="rvfit">${FITS.map((f) => `<button type="button" class="fchip" data-fit="${f}">${f}</button>`).join('')}</div></div>
    <div class="row2"><div class="fld"><label for="rvsz">Size you bought <span class="note">(optional)</span></label><select id="rvsz" class="inp"><option value="">Select</option>${SIZES.map((s) => `<option>${s}</option>`).join('')}</select></div><div class="fld"><label for="rvt">Title <span class="note">(optional)</span></label><input class="inp" id="rvt" maxlength="80" placeholder="Sum it up"></div></div>
    <div class="fld"><label for="rvx">Your review</label><textarea class="inp" id="rvx" rows="4" maxlength="1000" placeholder="Fabric, fit, print quality, how it washes…"></textarea><div class="err"></div></div>
    <div class="fld"><label>Photos <span class="note">(optional, up to 3)</span></label><div class="rvups" id="rvups"><label class="rvadd" for="rvf">${I('camera')}<span>Add photo</span></label><input type="file" id="rvf" accept="image/jpeg,image/png,image/webp" multiple hidden></div></div>
    <p class="note" style="margin:0">Posting as <b>${esc(S.user.name || 'you')}</b>. Please keep it honest and about the product.</p>
    <button class="btn p blk" type="submit">${I('send')} Post review</button></form>`);
  const lbl = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Love it'];
  const paint = () => { $$('#rvpick [data-st]').forEach((b) => { b.classList.toggle('on', +b.dataset.st <= st); b.setAttribute('aria-checked', +b.dataset.st === st) }); $('#rvsl').textContent = st ? lbl[st] : 'Tap a star' };
  $('#rvpick').addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (!b) return; st = +b.dataset.st; $('#rvse').textContent = ''; paint() });
  $('#rvfit').addEventListener('click', (e) => { const b = e.target.closest('[data-fit]'); if (!b) return; fit = fit === b.dataset.fit ? '' : b.dataset.fit; $$('#rvfit .fchip').forEach((x) => x.classList.toggle('on', x.dataset.fit === fit)) });
  const thumbs = () => { $$('#rvups .rvth').forEach((x) => x.remove()); $('#rvups').insertAdjacentHTML('afterbegin', ph.map((s, i) => `<div class="rvth"><img src="${s}" alt=""><button type="button" data-rpx="${i}" aria-label="Remove photo">${I('x')}</button></div>`).join('')); $('.rvadd').hidden = ph.length >= 3 };
  $('#rvups').addEventListener('click', (e) => { const x = e.target.closest('[data-rpx]'); if (x) { ph.splice(+x.dataset.rpx, 1); thumbs() } });
  $('#rvf').addEventListener('change', async (e) => {
    for (const f of [...e.target.files].slice(0, 3 - ph.length)) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast('Use a JPG, PNG or WebP photo', 0, 1); continue }
      if (f.size > 10 * 1024 * 1024) { toast('Photo is over 10 MB', 0, 1); continue }
      try { const img = await loadImg(URL.createObjectURL(f)); const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ph.push(c.toDataURL('image/jpeg', 0.78)) } catch { toast('Couldn’t read that photo', 0, 1) }
    }
    e.target.value = ''; thumbs();
  });
  $('#rvF').addEventListener('submit', (e) => {
    e.preventDefault();
    const x = $('#rvx').value.trim();
    if (!st) $('#rvse').textContent = 'Choose a star rating';
    const ok = field('rvx', x.length >= 10, 'Write at least 10 characters');
    if (!st || !ok) return;
    const r = { id: 'r' + Date.now().toString(36), pid, st, t: $('#rvt').value.trim(), x, fit, sz: $('#rvsz').value, ph, name: (S.user.name || 'Customer').split(' ')[0] + ((S.user.name || '').split(' ')[1] ? ' ' + S.user.name.split(' ')[1].charAt(0) + '.' : ''), by: S.user.email || S.user.phone, ver: bought(pid), at: Date.now() };
    S.rev.unshift(r);
    try { save('rev', S.rev); localStorage.getItem('idp_rev') } catch {}
    closeAll(); toast('Thanks! Your review is live'); softRefresh();
  });
}

/* orders: actions + details */
const oAct = (o) => S.oact[o.id];
const retOpen = (o) => o.st === 4 && o.ret && o.ret !== '—' && Date.parse(o.ret) >= new Date().setHours(0, 0, 0, 0);
const oBadge = (o) => { const a = oAct(o); return a ? `<span class="ost ${a.k === 'cancel' ? 'sx' : 'sr'}">${I(a.k === 'cancel' ? 'x' : 'undo')}${a.k === 'cancel' ? 'Cancel requested' : 'Return requested'}</span>` : `<span class="ost s${o.st}">${o.st === 4 ? I('check') : '<i></i>'}${STEPS[o.st]}</span>` };
function oActions(o) {
  const a = oAct(o), b = [];
  if (!a && o.st < 2) b.push(`<button class="btn o" data-ocan="${o.id}">${I('x')} Cancel order</button>`);
  if (!a && retOpen(o)) b.push(`<button class="btn o" data-oret="${o.id}">${I('undo')} Return</button>`);
  return b.join('');
}
function oActSheet(id, k) {
  const RS = k === 'cancel' ? RS_CANCEL : RS_RETURN;
  sheet(`<form id="oaF" class="oaf" novalidate><h2 class="d">${k === 'cancel' ? 'CANCEL ORDER' : 'RETURN ITEMS'}</h2><p class="mut" style="margin:0">Order <b style="color:var(--ink)">${id}</b> · ${k === 'cancel' ? 'Prepaid orders are refunded to the original payment method in 5–7 business days.' : 'Pickup is arranged from your delivery address. Refunds go out once the item reaches us.'}</p>
    <div class="fld"><label>Reason</label><div class="rsn">${RS.map((r, i) => `<label><input type="radio" name="oar" value="${esc(r)}" ${i ? '' : ''}><span>${esc(r)}</span></label>`).join('')}</div><div class="err" id="oare"></div></div>
    <div class="fld"><label for="oan">Anything else? <span class="note">(optional)</span></label><textarea class="inp" id="oan" rows="3" maxlength="500" placeholder="${k === 'cancel' ? 'Tell us more' : 'Describe the issue — this helps us fix it'}"></textarea></div>
    <div class="mua"><button class="btn p" type="submit">${I('check')} Submit request</button><button class="btn o" type="button" data-close>Keep order</button></div></form>`);
  $('#oaF').addEventListener('submit', (e) => {
    e.preventDefault(); const r = $('input[name="oar"]:checked');
    if (!r) { $('#oare').textContent = 'Choose a reason'; return }
    S.oact[id] = { k, r: r.value, n: $('#oan').value.trim(), at: Date.now() }; save('oact', S.oact);
    closeAll(); toast(k === 'cancel' ? 'Cancel request sent — we’ll confirm by email' : 'Return request sent — pickup details coming by email');
    if (cur === 'orders') olist(); else route2();
  });
}
const route2 = () => { const keep = scrollY; softRefresh(); scrollTo({ top: keep, behavior: 'instant' }) };
function orderDetail(id) {
  if (needLogin('order-' + id)) return '';
  const o = allOrders().find((x) => x.id === id);
  if (!o) return `<section class="w">${empty('box', 'ORDER NOT FOUND', 'We couldn’t find this order on your account.', 'View all orders', '#orders')}</section>`;
  const tot = oTotal(o), cod = /cash|cod/i.test(o.pay);
  const x = o.pr || { sub: tot, multi: 0, cpn: 0, cr: 0, ship: cod ? COD_FEE : 0, total: tot + (cod ? COD_FEE : 0) };
  const ad = o.addr || (S.addr.find((a) => a.def) || null), a = oAct(o), qty = o.items.reduce((s, l) => s + l.q, 0);
  return `${pageHead(['<a href="#account">Account</a>', '<a href="#orders">Orders</a>', `<span>${o.id}</span>`], `ORDER <span class="grad">${o.id.replace('ID-', '#')}</span>`, `Placed on ${o.date}${o.sample ? ' · sample order' : ''}`)}
  <section class="w od" style="padding-bottom:64px"><div class="two">
    <div>
      <div class="box odst">
        ${a ? `<div class="odnote">${I('undo')}<div><b>${a.k === 'cancel' ? 'Cancellation' : 'Return'} requested on ${ago(a.at)}</b><span>Reason: ${esc(a.r)}${a.n ? ` — “${esc(a.n)}”` : ''}</span></div></div>` : ''}
        ${tracker(o)}
        ${oInfo(o)}
        <div class="oact">${oActions(o)}<button class="btn o" data-track="${o.id}">${I('refresh')} Refresh status</button></div>
      </div>
      <div class="box"><h2 class="d">ITEMS · ${qty}</h2>${o.items.map((l) => { const p = byId(l.id); return `<div class="odi"><a href="#p-${p.id}"><img src="${im(p.id)}" alt="" loading="lazy"></a><div><a href="#p-${p.id}"><b>${esc(p.name)}</b></a><span class="note">Size ${l.s} · Qty ${l.q} · ${rs(p.price)} each</span>${o.st === 4 && !p.id.startsWith('cx-') ? `<button class="odrv" data-wrev="${p.id}">${I('star')} Rate this tee</button>` : ''}</div><b>${rs(p.price * l.q)}</b></div>` }).join('')}</div>
    </div>
    <div class="side">
      <div class="sum"><div class="d" style="font-size:30px">ORDER SUMMARY</div>
        <div class="r"><span>Items subtotal (${qty})</span><b>${rs(x.sub)}</b></div>${x.multi ? `<div class="r disc"><span>Multi-buy discount</span><b>−${rs(x.multi)}</b></div>` : ''}${x.cpn ? `<div class="r disc"><span>Coupon${o.cpn ? ' ' + o.cpn : ''}</span><b>−${rs(x.cpn)}</b></div>` : ''}${x.cr ? `<div class="r disc"><span>Credit points</span><b>−${rs(x.cr)}</b></div>` : ''}
        <div class="r"><span>Shipping</span><b>${x.ship ? rs(x.ship) : '<span class="free">Free</span>'}</b></div><div class="r tot"><span>Grand total</span><span>${rs(x.total)}</span></div>
        <div class="odpay">${I(cod ? 'cash' : 'lock')}<div><span class="note">Payment method</span><b>${esc(o.pay)}</b></div></div>
      </div>
      <div class="box odad"><h2 class="d">SHIPPING ADDRESS</h2>${ad ? `<div><b>${esc(ad.name)}</b><p class="mut" style="margin:4px 0">${esc(ad.l1)}${ad.l2 ? ', ' + esc(ad.l2) : ''}<br>${esc(ad.city)}, ${esc(ad.state)} ${esc(ad.pin)}<br>India</p><span class="note">${I('phone')} +91 ${esc(ad.phone)}</span></div>` : `<p class="mut" style="margin:0">${o.sample ? 'Sample order — no address on file.' : 'Address saved with the order.'}</p>`}</div>
      <div class="oact" style="display:grid;gap:10px"><button class="btn p blk" data-again="${o.id}">${I('bag')} Buy it again</button><button class="btn o blk" data-rcpt="${o.id}">${I('dl')} Download receipt</button><a class="btn o blk" href="#chat">${I('chat')} Need help?</a><a class="more" href="#orders" style="justify-self:center">${I('left')} All orders</a></div>
    </div>
  </div></section>`;
}

/* receipt — prints only the receipt (save as PDF from the print dialog) */
function receiptHTML(o) {
  const tot = oTotal(o), cod = /cash|cod/i.test(o.pay);
  const x = o.pr || { sub: tot, multi: 0, cpn: 0, cr: 0, ship: cod ? COD_FEE : 0, total: tot + (cod ? COD_FEE : 0) }, ad = o.addr;
  return `<div class="rcpt"><div class="rch"><img src="${logoSrc()}" alt="Ink Dapper"><div><b>RECEIPT</b><span>No. R-${o.id.replace(/\D/g, '')}</span></div></div>
  <div class="rcm"><div><span>Order</span><b>${o.id}</b></div><div><span>Date</span><b>${o.date}</b></div><div><span>Payment</span><b>${esc(o.pay)}</b></div></div>
  <table><thead><tr><th>Item</th><th>Size</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${o.items.map((l) => { const p = byId(l.id); return `<tr><td>${esc(p.name)}</td><td>${l.s}</td><td>${l.q}</td><td>${rs(p.price * l.q)}</td></tr>` }).join('')}</tbody></table>
  <div class="rct"><div><span>Subtotal</span><b>${rs(x.sub)}</b></div>${x.multi ? `<div><span>Multi-buy discount</span><b>−${rs(x.multi)}</b></div>` : ''}${x.cpn ? `<div><span>Coupon ${o.cpn || ''}</span><b>−${rs(x.cpn)}</b></div>` : ''}${x.cr ? `<div><span>Credit used</span><b>−${rs(x.cr)}</b></div>` : ''}<div><span>Shipping</span><b>${x.ship ? rs(x.ship) : 'Free'}</b></div><div class="g"><span>Total paid</span><b>${rs(x.total)}</b></div></div>
  ${ad ? `<div class="rca"><span>Billing address</span><b>${esc(ad.name)}</b><p>${esc(ad.l1)}, ${esc(ad.city)}, ${esc(ad.state)} ${esc(ad.pin)}, India · +91 ${esc(ad.phone)}</p></div>` : ''}
  <p class="rcf">Ink Dapper · Vellore, Tamil Nadu · inkdapper.com${o.sample ? ' · sample order' : ''}</p></div>`;
}
function printReceipt(id) {
  const o = allOrders().find((x) => x.id === id) || (S.order && S.order.id === id ? S.order : null); if (!o) return;
  let box = $('#printbox'); if (!box) { box = document.createElement('div'); box.id = 'printbox'; document.body.appendChild(box) }
  box.innerHTML = receiptHTML(o); document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); removeEventListener('afterprint', done) };
  addEventListener('afterprint', done);
  try { print(); setTimeout(done, 1500) } catch { done(); toast('Printing isn’t available here — open the site in your browser to save the PDF', 0, 1) }
}

/* checkout extras */
const cpnMsg = () => { const c = S.cpn && COUPONS[S.cpn]; if (!c) return ''; const x = priceOf(); return x.cpn ? '' : `<span class="bad">Add ${rs(c.min - (x.sub - x.multi))} more to use ${S.cpn}</span>` };
const tickets = () => {
  const x = priceOf(), base = x.sub - x.multi;
  return Object.entries(COUPONS).map(([k, c]) => {
    const ok = base >= c.min, on = S.cpn === k && ok, save = Math.min(c.max, c.t === 'pct' ? Math.round((base * c.v) / 100) : c.v);
    return `<button type="button" class="tik ${on ? 'on' : ''} ${ok ? '' : 'lock'}" data-cpn="${k}" aria-pressed="${on}" aria-label="${k}: ${esc(c.d)}"><span class="tik-l"><b>${c.t === 'pct' ? c.v + '%' : '₹' + c.v}</b><small>OFF</small></span><span class="tik-r"><code>${k}</code>${ok ? `<em>${on ? `${I('check')}Saved ${rs(save)}` : `Save ${rs(save)}`}</em>` : `<em class="lk">${I('lock')}${rs(c.min - base)} more</em><i class="tik-p"><b style="width:${Math.min(100, (base / c.min) * 100)}%"></b></i>`}</span>${ok ? `<span class="tik-x">${on ? I('x') : I('plus')}</span>` : ''}</button>`;
  }).join('');
};
const wallet = () => { const x = priceOf($('input[name="pay"]:checked')?.value || 'rzp'); return S.user ? `<label class="wal ${S.useCr ? 'on' : ''}" id="wal"><span class="wal-c">${I('gift')}</span><span class="wal-t"><b>Credit points</b><small>${points()} pts · 1 pt = ₹1</small></span><span class="wal-v">${S.useCr && x.cr ? '−' + rs(x.cr) : rs(points())}</span><input type="checkbox" id="useCr" ${S.useCr ? 'checked' : ''} aria-label="Use credit points"><i class="wal-s"></i></label>` : `<a class="wal guest" href="#login"><span class="wal-c">${I('gift')}</span><span class="wal-t"><b>Credit points</b><small>Sign in to use your points</small></span>${I('arrow')}</a>` };
const coExtras = () => `<div class="cox">
  <div class="cpn"><div class="cpnh"><b>${I('gift')} Offers</b><span>${Object.keys(COUPONS).length} available</span></div>
    <div class="cpnr"><input class="inp" id="cpnI" placeholder="Enter coupon code" autocomplete="off" autocapitalize="characters" value="${esc(S.cpn)}" aria-label="Coupon code"><button type="button" id="cpnB">${S.cpn ? 'Remove' : 'Apply'}</button></div>
    <div id="cpnM" class="cpnm" aria-live="polite">${cpnMsg()}</div>
    <div class="tix" id="tix">${tickets()}</div></div>
  <div id="walW">${wallet()}</div>
</div>`;
function coExtrasWire() {
  const pm = () => $('input[name="pay"]:checked')?.value || 'rzp';
  const upd = () => { $('#coSum').innerHTML = sumRows(pm()); $('#cpnM').innerHTML = cpnMsg(); $('#cpnB').textContent = S.cpn ? 'Remove' : 'Apply'; $('#tix').innerHTML = tickets(); $('#walW').innerHTML = wallet(); const t = priceOf(pm()).total; $('#coBtn').innerHTML = pm() === 'cod' ? `Place order · ${rs(t)} ${I('arrow', 'ar')}` : `${I('lock')} Pay ${rs(t)} securely` };
  const apply = (code) => {
    code = (code || '').trim().toUpperCase();
    if (!code) { $('#cpnM').innerHTML = '<span class="bad">Enter a coupon code</span>'; return }
    const c = COUPONS[code];
    if (!c) { $('#cpnM').innerHTML = `<span class="bad">“${esc(code)}” isn’t a valid code</span>`; return }
    const x = priceOf(), base = x.sub - x.multi;
    if (base < c.min) { $('#cpnM').innerHTML = `<span class="bad">${I('lock')} Add ${rs(c.min - base)} more to use ${code}</span>`; return }
    S.cpn = code; $('#cpnI').value = code; upd();
  };
  const clear = () => { S.cpn = ''; $('#cpnI').value = ''; upd() };
  $('#cpnB').addEventListener('click', () => (S.cpn ? clear() : apply($('#cpnI').value)));
  $('#cpnI').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(e.target.value) } });
  $('#tix').addEventListener('click', (e) => { const b = e.target.closest('[data-cpn]'); if (!b) return; S.cpn === b.dataset.cpn ? clear() : apply(b.dataset.cpn) });
  $('#walW').addEventListener('change', (e) => { if (e.target.id === 'useCr') { S.useCr = e.target.checked; upd() } });
  $$('input[name="pay"]').forEach((r) => r.addEventListener('change', upd));
  /* quick fill: saved address, location, PIN lookup */
  const fill = (a) => { const set = (id, v) => { const i = $('#' + id); if (i && v) { i.value = v; field(id, true, '') } }; set('cn', a.name); set('cp', a.phone); set('ca', [a.l1, a.l2].filter(Boolean).join(', ')); set('cc', a.city); set('cz', a.pin); set('cs', a.state) };
  $$('[data-fa]').forEach((b) => b.addEventListener('click', () => { fill(S.addr[+b.dataset.fa]); $$('[data-fa]').forEach((x) => x.classList.toggle('on', x === b)); toast('Address filled in') }));
  const auto = (on) => $$('#cc,#cs').forEach((i) => i.closest('.fld').classList.toggle('auto', on));
  let pinT = 0;
  const lookup = async (pin) => {
    const my = ++pinT;
    try { const r = await fetch('https://api.postalpincode.in/pincode/' + pin); const j = await r.json(); if (my !== pinT) return; const po = j && j[0] && j[0].PostOffice && j[0].PostOffice[0]; if (!po) { field('cz', false, 'We couldn’t find this PIN code'); return } $('#cc').value = po.District; $('#cs').value = po.State; field('cc', true, ''); field('cs', true, ''); auto(true) } catch { /* offline or blocked: type it in */ }
  };
  $('#cz').addEventListener('input', (e) => { auto(false); if (/^[1-8]\d{5}$/.test(e.target.value)) lookup(e.target.value) });
  $('#useLoc')?.addEventListener('click', () => {
    const b = $('#useLoc');
    if (!navigator.geolocation) { toast('Location isn’t available on this device', 0, 1); return }
    b.classList.add('busy');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=json`); const j = await r.json(); const a = j.address || {}; fill({ city: a.city || a.town || a.village || a.county, state: a.state, pin: a.postcode, l1: [a.house_number, a.road, a.suburb || a.neighbourhood].filter(Boolean).join(', ') }); toast('Location filled in — please check the details') } catch { toast('Couldn’t read your location — please type the address', 0, 1) }
      b.classList.remove('busy');
    }, () => { b.classList.remove('busy'); toast('Location permission was denied', 0, 1) }, { timeout: 10000 });
  });
}

/* checkout stepper */
const stepper = (at) => `<ol class="stp" aria-label="Checkout progress">${[['Bag', '#bag'], ['Details'], ['Done']].map(([t, h], i) => { const k = i + 1, st = k < at ? 'dn' : k === at ? 'cur' : ''; const inner = `<span class="stp-b">${k < at ? I('check') : k}</span><b>${t}</b>`; return `<li class="${st}" ${k === at ? 'aria-current="step"' : ''}>${h && k < at ? `<a href="${h}" aria-label="Back to ${t}">${inner}</a>` : inner}</li>` }).join('')}</ol>`;

/* order tracker */
const TICO = ['file', 'box', 'truck', 'nav', 'home'];
const tSub = (o, k) => (k < o.st || o.st === 4 ? 'Done' : k === o.st ? 'In progress' : 'Pending');
function tracker(o, mini) {
  const a = oAct(o), done = o.st === 4;
  const title = a ? (a.k === 'cancel' ? 'Cancel requested' : 'Return requested') : STEPS[o.st];
  const eta = o.eta.replace(/^Delivered\s*/, '');
  const line = a ? `${a.k === 'cancel' ? 'Cancellation' : 'Return'} requested ${rel(a.at).toLowerCase()}` : done ? `Delivered on ${eta}` : `Arriving by ${eta}`;
  const cls = `trk ${mini ? 'tmini' : ''} ${a ? 'halt' : ''} ${done ? 'fin' : ''}`;
  if (mini) return `<div class="${cls}" role="img" aria-label="${esc(title)} · step ${o.st + 1} of 5"><div class="tm-h"><span class="tm-i">${I(a ? 'undo' : done ? 'check' : TICO[o.st])}</span><b>${title}</b><span>${a ? 'Under review' : done ? eta : 'By ' + eta}</span></div><div class="tm-seg">${STEPS.map((s, k) => `<i class="${k < o.st || done ? 'dn' : ''} ${k === o.st && !done ? 'cur' : ''}"></i>`).join('')}</div></div>`;
  return `<div class="${cls}" style="--p:${o.st / 4}">
    <div class="trk-hero"><span class="trk-ic">${I(a ? 'undo' : done ? 'check' : TICO[o.st])}</span><span class="trk-t"><b>${title}</b><span>${line}</span></span><span class="trk-n">${o.st + 1}<small>/5</small></span></div>
    <ol class="trk-steps">${STEPS.map((s, k) => { const d = k < o.st || done, c = k === o.st && !done; return `<li class="${d ? 'dn' : ''} ${c ? 'cur' : ''}" aria-label="${s}: ${d ? 'done' : c ? 'in progress' : 'pending'}"><span class="trk-b">${d ? I('check') : I(TICO[k])}</span><span class="trk-l">${s}</span></li>` }).join('')}</ol>
    ${!a && !done ? `<div class="trk-nx"><span>Next up</span><b>${STEPS[o.st + 1]}</b>${I(TICO[o.st + 1])}</div>` : ''}
  </div>`;
}
function oInfo(o) {
  const today = new Date().setHours(0, 0, 0, 0), left = o.st === 4 && o.ret && o.ret !== '—' ? Math.ceil((Date.parse(o.ret) - today) / 864e5) : null;
  const rw = o.st !== 4 ? '7 days after delivery' : left > 0 ? `${left} ${left === 1 ? 'day' : 'days'} left` : left === 0 ? 'Last day today' : 'Closed';
  const rows = [['clock', 'Order date', o.date], [o.st === 4 ? 'check' : 'truck', o.st === 4 ? 'Delivered' : 'Expected by', o.eta.replace(/^Delivered\s*/, '')], ['undo', 'Return by', o.ret], ['shield', 'Return window', rw]];
  return `<div class="oinfo">${rows.map(([ic, l, v], i) => `<div class="${i === 3 && left !== null ? (left >= 0 ? 'open' : 'shut') : ''}"><span class="oi-i">${I(ic)}</span><span class="oi-t"><small>${l}</small><b>${v}</b></span>${i === 3 && left !== null && left >= 0 ? `<i class="oi-p"><b style="width:${Math.max(4, Math.min(100, (left / 7) * 100))}%"></b></i>` : ''}</div>`).join('')}</div>`;
}

/* shop: colour + gender filters */
const colCounts = (o) => { const m = {}; shopRes({ ...o, clr: [] }).forEach((p) => (m[colOf(p)] = (m[colOf(p)] || 0) + 1)); return m };

/* share */
async function shareP(p) {
  const url = LIVE.replace(/\/$/, '') + '/product/' + p.id, text = `${p.name} — ${rs(p.price)} at Ink Dapper`;
  if (navigator.share && !fine) { try { await navigator.share({ title: p.name, text, url }); return } catch (e) { if (e && e.name === 'AbortError') return } }
  sheet(`<h2 class="d">SHARE THIS TEE</h2><div class="shp"><img src="${im(p.id)}" alt=""><div><b>${esc(p.name)}</b><span class="note">${rs(p.price)}</span></div></div>
  <div class="shg"><a class="shb" href="https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}" target="_blank" rel="noopener"><span class="mi">${I('chat')}</span>WhatsApp</a><button class="shb" data-shc="${esc(url)}"><span class="mi">${I('copy')}</span>Copy link</button><button class="shb" data-shc="${esc(text + '\n' + url + '\n#inkdapper')}" data-shm="Caption copied — paste it on Instagram"><span class="mi">${I('insta')}</span>Copy for Instagram</button><a class="shb" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" target="_blank" rel="noopener"><span class="mi">${I('fb')}</span>Facebook</a></div>`);
}

document.addEventListener('change', (e) => { const sel = e.target.closest('[data-ls]'); if (!sel) return; const i = +sel.dataset.ls, l = S.bag[i]; if (!l) return; const dup = S.bag.findIndex((x, k) => k !== i && x.id === l.id && x.s === sel.value); if (dup > -1) { S.bag[dup].q = Math.min(10, S.bag[dup].q + l.q); S.bag.splice(i, 1) } else l.s = sel.value; persist(); counts(); refreshBag(); toast('Size changed to ' + sel.value) });

/* ---------- careers ---------- */
function jobs() {
  const j = { t: 'Sticker Design Specialist', loc: 'Vellore, Tamil Nadu', type: 'Freelancing', exp: '2-4 years', d: 'We are looking for a creative and detail-oriented Sticker Design Specialist to join our team. You will create realistic, high-quality sticker designs for our t-shirt models.', req: ['Proficiency in Adobe Photoshop, Illustrator, and other design software', 'Strong understanding of print design and color theory', 'Experience with sticker design and application techniques', 'Ability to create realistic and detailed designs', 'Knowledge of different sticker materials and finishes', 'Portfolio demonstrating sticker design work', 'Good communication skills and attention to detail'], res: ['Design creative and realistic stickers for t-shirt models', 'Ensure perfect execution and visual quality of designs', 'Collaborate with the design team to maintain brand consistency', 'Research current design trends and techniques', 'Prepare designs for print production', 'Review and refine designs based on feedback', 'Maintain organized design files and documentation'], ben: ['Flexible working hours', 'Remote work opportunity', 'Creative and collaborative work environment', 'Professional development opportunities', 'Project-based compensation', 'Portfolio building opportunities'], sk: ['Adobe Photoshop', 'Adobe Illustrator', 'Print Design', 'Color Theory', 'Sticker Design', 'Creative Design', 'Attention to Detail'] };
  const li = (xs) => `<ul class="tick">${xs.map((x) => `<li>${I('check')}${esc(x)}</li>`).join('')}</ul>`;
  return `${pageHead(['<span>Careers</span>'], 'CREATIVE <span class="grad">TEAM</span>', 'Help us make streetwear people want to be seen in.')}
  <section class="w"><div class="why">${[['sparkle', 'Innovation first', 'New ideas, new drops, new ways to print.'], ['users', 'Collaborative team', 'Small team, big ownership, honest feedback.'], ['star', 'Growth opportunities', 'Build a portfolio that actually ships.']].map(([ic, t, d], i) => `<div class="wc" data-r style="--i:${i}"><div><div class="top"><span class="ic">${I(ic)}</span></div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}</div></section>
  <section class="w" style="padding-block:28px 64px"><div class="sh" data-o><div><span class="chip"><i></i>OPEN ROLES · 1</span><h2 class="d wipe">NOW HIRING</h2></div></div>
  <article class="job" data-r><div class="jh"><div><h3 class="d">${j.t}</h3><div class="jtags"><span>${I('pin')}${j.loc}</span><span>${I('brief')}${j.type}</span><span>${I('clock')}${j.exp}</span></div></div><a class="btn p" href="mailto:support@inkdapper.com?subject=${encodeURIComponent('Application for ' + j.t + ' - Ink Dapper')}">Apply now ${I('arrow', 'ar')}</a></div>
  <p class="mut">${j.d}</p><div class="skl">${j.sk.map((s) => `<span>${s}</span>`).join('')}</div>
  <div class="acc"><details open><summary>Requirements ${I('plus')}</summary><div class="ac">${li(j.req)}</div></details><details><summary>Responsibilities ${I('plus')}</summary><div class="ac">${li(j.res)}</div></details><details><summary>Benefits &amp; perks ${I('plus')}</summary><div class="ac">${li(j.ben)}</div></details></div></article></section>`;
}

/* ---------- policies ---------- */
function policy(k) {
  const p = POL[k]; if (!p) return notfound();
  const icons = { shipping: 'truck', refund: 'undo', privacy: 'shield', terms: 'file' };
  const others = [['shipping', 'Shipping & delivery'], ['refund', 'Cancellation & refund'], ['privacy', 'Privacy policy'], ['terms', 'Terms & conditions']].filter(([x]) => x !== k);
  return `${pageHead(['<span>Help</span>', `<span>${esc(p.h1)}</span>`], esc(p.h1).toUpperCase(), esc(p.intro))}
  <section class="w"><div class="chips pjump" aria-label="Jump to section">${p.parts.map((s, i) => `<button class="fchip" data-jump="ps${i}">${esc(s.t)}</button>`).join('')}</div></section>
  <section class="w" style="padding-block:20px 40px"><div class="pol">${p.parts.map((s, i) => `<div class="polc" id="ps${i}" data-r style="--i:${i % 4}"><div class="pt"><span class="pn">${String(i + 1).padStart(2, '0')}</span><h2 class="d">${esc(s.t)}</h2>${I(icons[k])}</div>${s.items.map((x) => x.startsWith('• ') ? `<p class="bl">${I('check')}<span>${esc(x.slice(2))}</span></p>` : /^[a-z]\) /.test(x) ? `<h3>${esc(x)}</h3>` : `<p>${esc(x)}</p>`).join('')}</div>`).join('')}</div>
  <div class="polhelp" data-r><div><b>Still have questions?</b><span>Our team replies within a day.</span></div><div class="mua"><a class="btn p" href="#chat">${I('chat')} Live chat</a><a class="btn o" href="#contact">Contact us</a></div></div>
  <div class="polmore">${others.map(([x, t]) => `<a href="#${x}"><span class="mi">${I(icons[x])}</span>${t}${I('right', 'mr')}</a>`).join('')}</div></section>`;
}
function notfound() { return `<section class="w">${empty('search', 'PAGE NOT FOUND', 'That link doesn’t go anywhere. Let’s get you back to the good stuff.', 'Back to home', '#home')}</section>` }

/* recently viewed + drop strip for home */
function homeExtras() {
  const seen = S.seen.map(byId).filter(Boolean);
  const acid = P.filter((p) => p.cat === 'acid');
  return `${swTeaser()}
<section class="w" style="padding-bottom:clamp(40px,6vw,80px)"><a class="deal" href="#shop-sale" data-r><span class="chip"><i></i>LIMITED TIME DEAL</span><b class="d">UP TO <span class="grad">${Math.max(...P.map(off))}% OFF</span></b><span class="dl-s">On selected drops · prices already cut, no code needed</span><span class="btn p dl-b">Shop the sale ${I('arrow', 'ar')}</span></a></section>
<section class="w rsec" style="padding-bottom:clamp(56px,8vw,112px)">${sh('HANDPICKED FAVOURITES', 'FEATURED PICKS', 'Styles our team keeps reaching for.', rnav('featured picks'))}<div class="rail" tabindex="0" aria-label="Featured picks">${FEAT.map(byId).filter(Boolean).map(card).join('')}</div></section>
<section class="w" style="padding-bottom:clamp(56px,8vw,112px)"><div class="spot2" data-r><div class="sp-img">${sImg('home-spot-0', 'loading="lazy"')}<span class="sp-tag d">ONE OF ONE</span></div><div class="sp-c"><span class="chip"><i></i>ACID WASH SPOTLIGHT</span><h2 class="d">NO TWO <span class="grad">ALIKE</span></h2><p class="mut">Every acid wash tee is hand-finished, so the fade on yours is yours alone. Heavy cotton, oversized cut.</p><div class="sp-row">${acid.map((p) => `<a href="#p-${p.id}" data-pid="${p.id}"><img src="${im(p.id)}" alt="${esc(p.name)}" loading="lazy"><span>${rs(p.price)}</span></a>`).join('')}</div><a class="btn p mag" href="#shop-acid">Shop acid wash ${I('arrow', 'ar')}</a></div></div></section>
<section class="w" style="padding-bottom:clamp(56px,8vw,112px)"><div class="drop" data-r><div class="dglow"></div><span class="chip"><i></i>NEXT DROP</span><h2 class="d">NEW DROPS <span class="grad">EVERY MONTH</span></h2><p class="mut">Be first in line. Get a WhatsApp ping the moment the next collection goes live.</p><div class="mua" style="justify-content:center"><a class="btn p mag" href="https://wa.me/919994005696?text=${encodeURIComponent('Notify me about the next Ink Dapper drop')}">${I('bell')} Notify me</a><a class="btn o" href="#shop">Shop current drop</a></div></div></section>
${seen.length ? `<section class="w rsec" style="padding-bottom:clamp(56px,8vw,112px)">${sh('PICK UP WHERE YOU LEFT OFF', 'RECENTLY VIEWED', '', rnav('recently viewed'))}<div class="rail" id="rvr" tabindex="0" aria-label="Recently viewed">${seen.map(card).join('')}</div></section>` : ''}
<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">${sh('#INKDAPPERFAM', 'WEAR IT. TAG US.', 'Post your fit and tag @ink_dapper to be featured.', `<a class="more" href="https://www.instagram.com/ink_dapper">${I('insta')} @ink_dapper</a>`)}<div class="look">${[['blue', 3], ['caramel', 4], ['green', 2], ['bsolid', 4], ['mustard', 3], ['white', 4]].map(([id, k], i) => `<a href="#p-${id}" data-r style="--i:${i}"><img src="${im(id, k)}" alt="" loading="lazy"><span>${I('insta')}</span></a>`).join('')}</div><p class="note">Lookbook photos from the catalogue. Customer photos appear here once reviews with photos come in.</p></section>
<section class="w" style="padding-bottom:clamp(56px,8vw,112px)">${sh('FROM THE JOURNAL', 'STYLE NOTES', 'Guides to wearing, styling and printing tees.', `<a class="more" href="#journal">All stories ${I('arrow')}</a>`)}<div class="jgrid">${BLOG.slice(0, 3).map((b, i) => `<a class="jc" href="#post-${b.slug}" data-r style="--i:${i}"><div class="ji"><img src="${bimg(b)}" style="${bpos(b)}" alt="" loading="lazy"><span class="jcat">${esc(b.cat)}</span></div><div class="jb"><h3>${esc(b.title)}</h3><span class="note">${b.mins} min read</span></div></a>`).join('')}</div></section>`;
}
const navKey = (h) => h.startsWith('p-') || h.startsWith('shop') ? 'shop' : (['checkout', 'done', 'bag'].includes(h) ? 'bag' : (['login', 'signup', 'verify', 'forgot', 'reset', 'orders', 'account'].includes(h) || h.startsWith('order-') ? 'account' : (h === 'custom' ? 'ai' : h)));


/* ---------- router with ink-spread view transitions ---------- */
const ROUTES = { home, shop: () => shop(), 'shop-acid': () => shop('acid'), 'shop-solid': () => shop('solid'), 'shop-custom': () => shop('custom'), bag, checkout, done, login, signup, verify, forgot, reset, account, orders, wishlist, about, contact, ai, custom, journal, bulk, chat, jobs, shipping: () => policy('shipping'), refund: () => policy('refund'), privacy: () => policy('privacy'), terms: () => policy('terms') };
let CVH = {}; try { CVH = JSON.parse(sessionStorage.getItem('idp_cvh')) || {} } catch {}
let VW = innerWidth; addEventListener('resize', () => { VW = innerWidth }, { passive: true });
const cvKey = (h) => h + '|' + VW;
function cvSave() {
  if (!cur) return;
  const xs = $$('#view > section.cv'); if (!xs.length) return;
  CVH[cvKey(cur)] = xs.map((x) => x.offsetHeight);
  try { sessionStorage.setItem('idp_cvh', JSON.stringify(CVH)) } catch {}
}
function cvMark(h) {
  const hs = CVH[cvKey(h)] || [];
  $$('#view > section').forEach((x, i) => { if (!i || x.querySelector('.sticky,[data-nocv]')) return; x.classList.add('cv'); const k = hs[i - 1]; if (k) x.style.containIntrinsicSize = 'auto ' + k + 'px' });
}
addEventListener('pagehide', () => cvSave());
let cur = '';
let routed = false;
let navFromCard = null;
function route() {
  const h = (location.hash || '#home').slice(1);
  const key = h.startsWith('p-') ? 'p' : h.startsWith('post-') ? 'post' : h.startsWith('order-') ? 'od' : h.startsWith('reviews-') ? 'rv' : (ROUTES[h] ? h : '404');
  const html = key === 'p' ? product(h.slice(2)) : key === 'post' ? post(h.slice(5)) : key === 'od' ? orderDetail(h.slice(6)) : key === 'rv' ? reviewsPage(h.slice(8)) : key === '404' ? notfound() : ROUTES[key]();
  if (html === '') return;
  /* scroll memory: back/forward (and reload) return to the exact spot */
  const st = history.state, ti = st && typeof st.i === 'number' ? st.i : null;
  const pop = cur !== '' && ti !== null && ti !== NAV.i;
  if (cur && h !== cur) POS[NAV.i] = Math.round(scrollY);
  if (cur && !pop) Object.keys(POS).forEach((k) => { if (+k > NAV.i) delete POS[k] });
  const want = pop ? (POS[ti] || 0) : (!routed && ti !== null ? (POS[ti] || 0) : 0);
  routed = true; posSave();
  if (cur && !key.startsWith('shop')) cvSave();
  const swap = () => {
    if (!want && scrollY) scrollTo({ top: 0, behavior: 'instant' });
    $('#view').innerHTML = html;
    if (!key.startsWith('shop')) cvMark(h);
    cur = h;
    RESTORING = !!want;
    if (want) scrollTo({ top: want, behavior: 'instant' });
    if (key === 'p' && navFromCard) { const m = $('#pimg'); if (m) m.style.viewTransitionName = 'pimg' }
    mount(key, h);
    RESTORING = false;
    if (want) posFix(want);
  };
  closeAll();
  if (document.startViewTransition && !reduce && cur) {
    document.documentElement.classList.add('vt');
    const t = document.startViewTransition(swap);
    t.finished.finally(() => { document.documentElement.classList.remove('vt'); $$('[style*="view-transition-name"]').forEach((e) => (e.style.viewTransitionName = '')); navFromCard = null });
  } else { swap(); navFromCard = null; const v = $('#view'); v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '' }
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-pid]');
  if (a && document.startViewTransition && !reduce) { const img = a.querySelector('img'); img.style.viewTransitionName = 'pimg'; navFromCard = a.dataset.pid }
}, true);
addEventListener('hashchange', route);

/* run after the next frame is on screen: reads then hit a clean layout instead of forcing a new one */
const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));
function setNav(h) {
  const n = navKey(h);
  $$('#nav a,#bnav a').forEach((a) => a.classList.toggle('on', a.dataset.n === n));
  $$('#nav a,#bnav a').forEach((a) => a.dataset.n === n ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  afterPaint(() => { pill($('#nav')); pill($('#bnav')) });
}
function pill(box) { if (!box) return; afterPaint(() => pillNow(box)) }
function pillNow(box) {
  if (!box) return;
  const on = box.querySelector('.on'), pl = box.querySelector('.pill');
  if (!pl) return;
  if (!on) { pl.style.opacity = 0; return }
  pl.style.opacity = 1;
  pl.style.width = on.offsetWidth + 'px';
  pl.style.transform = `translateX(${on.offsetLeft}px)`;
  if (!box.classList.contains('bnav')) { pl.style.top = on.offsetTop + 'px'; pl.style.height = on.offsetHeight + 'px' }
}
addEventListener('resize', () => { pill($('#nav')); pill($('#bnav')); pill($('#tabs')); pill($('#ptabs')) });
if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => { pill($('#nav')); pill($('#bnav')) }); ['#nav', '#bnav'].forEach((s) => $(s) && ro.observe($(s))) }
/* store opening hours in IST: Mon–Sat 10–20, Sun 11–18 */
function storeStatus() {
  const now = new Date(Date.now() + 330 * 60000);
  const day = now.getUTCDay(), h = now.getUTCHours() + now.getUTCMinutes() / 60;
  const hrs = (d) => (d === 0 ? [11, 18] : [10, 20]);
  const [o, c] = hrs(day); const fmt = (x) => (x > 12 ? x - 12 + ' PM' : x + ' AM');
  let t, open = false;
  if (h >= o && h < c) { open = true; t = `Open now · until ${fmt(c)}` }
  else if (h < o) t = `Closed · opens today ${fmt(o)}`;
  else t = `Closed · opens tomorrow ${fmt(hrs((day + 1) % 7)[0])}`;
  $$('[data-open]').forEach((e) => { e.innerHTML = `<i></i>${t}`; e.classList.toggle('on', open) });
  /* footer store card: week strip, today's row, live timeline */
  const dur = (x) => { const m = Math.max(1, Math.round(x * 60)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? (m % 60) + 'm' : ''}`.trim() : m + 'm' };
  $$('[data-week]').forEach((w) => [...w.children].forEach((d, k) => { const dd = (k + 1) % 7; d.className = (dd === day ? 'on ' : '') + (dd === 0 ? 'sun' : '') }));
  $$('[data-row]').forEach((r) => r.classList.toggle('td', (r.dataset.row === 'su') === (day === 0)));
  const p = Math.min(1, Math.max(0, (h - o) / (c - o)));
  $$('[data-tl]').forEach((tl) => {
    tl.style.setProperty('--p', p); tl.classList.toggle('open', open); tl.classList.toggle('pre', h < o);
    tl.querySelector('[data-tlo]').textContent = fmt(o); tl.querySelector('[data-tlc]').textContent = fmt(c);
    tl.querySelector('[data-tlt]').textContent = open ? `${dur(c - h)} left today` : h < o ? `Opens in ${dur(o - h)}` : 'Closed for today';
  });
}
setInterval(storeStatus, 60000);
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const done = () => { b.classList.add('done'); toast('Store address copied'); setTimeout(() => b.classList.remove('done'), 1800) };
  (navigator.clipboard ? navigator.clipboard.writeText(b.dataset.copy) : Promise.reject()).then(done, () => { const t = document.createElement('textarea'); t.value = b.dataset.copy; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done() } catch {} t.remove() });
});
/* footer: accordions on phones, always open on desktop */
const fxm = matchMedia('(min-width:900px)');
const fxSync = () => $$('#ft details.fx').forEach((d) => { d.open = fxm.matches });
fxm.addEventListener('change', fxSync); fxSync();

/* ---------- per-page wiring ---------- */
let heroTimer;
function mount(key, h) {
  document.body.classList.toggle('authm', ['login', 'signup', 'verify', 'forgot', 'reset'].includes(key));
  setNav(h);
  clearInterval(heroTimer);
  if (key === 'home') { latest(); heroInit(); typeLoop(); nlWire() }
  if (key.startsWith('shop')) { shopGrid(); shopWire(); sgWire() }
  if (key === 'ai' || key === 'custom') stWire();
  if (key === 'p') pdpInit(h.slice(2));
  if (key === 'checkout') coWire();
  const isAuth = ['login', 'signup', 'verify', 'forgot', 'reset'].includes(key);
  document.body.classList.toggle('authm', isAuth);
  if (isAuth) authWire(key);
  if (key === 'account') ptab();
  if (key === 'orders') olist();
  if (key === 'rv' || key === 'reviews') rvWire();
  document.body.classList.toggle('nofab', ['chat', 'checkout', 'done', 'login', 'signup', 'verify', 'forgot', 'reset', 'swipe', 'ai', 'custom', 'p'].includes(key));
  if (key === 'bulk') bulkWire();
  if (key === 'chat') chatWire();
  if (key === 'contact') ctWire();
  if (key === 'swipe') swWire();
  if (key === 'done' && S.order) confetti();
  storeStatus();
  reveal(); countUp(); magnet();
  moMount(); offWatch();
  $$('#view .grid:not(.sgb):not(.sgf-sk)').forEach(pcWatch);
  const mk = cur;
  afterPaint(() => {
    if (cur !== mk) return;
    $$('#view .rail').forEach(railInit);
    $$('#view .grid:not(.sgb):not(.sgf-sk)').forEach(pcSize);
    $('#view').focus({ preventScroll: true });
  });
}

/* hero rack */
function heroInit() {
  const rack = $('#rack'); if (!rack) return;
  const cards = $$('.rk', rack), dots = $$('[data-rd]', rack), n = cards.length;
  let at = 0;
  const show = (i) => { at = (i + n) % n; cards.forEach((c, k) => c.dataset.p = String((k - at + n) % n)); dots.forEach((d, k) => d.classList.toggle('on', k === at)) };
  const next = () => show(at + 1);
  const start = () => { clearInterval(heroTimer); if (!reduce) heroTimer = setInterval(next, 6000) };
  rack.addEventListener('click', (e) => { const b = e.target.closest('[data-rk]'); const d = e.target.closest('[data-rd]'); if (b) { e.preventDefault(); show(at + +b.dataset.rk); start() } if (d) { e.preventDefault(); show(+d.dataset.rd); start() } const c = e.target.closest('.rk'); if (c && c.dataset.p !== '0') { e.preventDefault(); show(cards.indexOf(c)); start() } });
  let x0 = null, moved = false;
  rack.addEventListener('pointerdown', (e) => { x0 = e.clientX; moved = false });
  rack.addEventListener('pointermove', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 10) moved = true });
  rack.addEventListener('pointerup', (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) { show(at + (dx < 0 ? 1 : -1)); start() } });
  rack.addEventListener('click', (e) => { if (moved) { e.preventDefault(); moved = false } }, true);
  new IntersectionObserver(([en]) => { rack.classList.toggle('paused', !en.isIntersecting); en.isIntersecting ? start() : clearInterval(heroTimer) }).observe(rack);
  const hero = $('#hero');
  if (fine && !reduce) { let raf; hero.addEventListener('pointermove', (e) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const r = hero.getBoundingClientRect(); hero.style.setProperty('--mx', (e.clientX - r.left) + 'px'); hero.style.setProperty('--my', (e.clientY - r.top) + 'px') }) }) }
  const mq = $('#mq'); if (mq) new IntersectionObserver(([en]) => mq.classList.toggle('stop', !en.isIntersecting)).observe(mq);
  show(0); start();
}
function railInit(rail) {
  if (!rail || rail._r) return; rail._r = 1;
  const sec = rail.closest('.rsec') || rail.parentElement, bar = sec.querySelector('.rprog i'), bs = $$('[data-rail]', sec);
  const upd = () => { const m = rail.scrollWidth - rail.clientWidth; if (bar) bar.style.transform = `scaleX(${m > 0 ? Math.max(.08, rail.scrollLeft / m) : 1})`; bs.forEach((b) => { b.disabled = m <= 4 || (+b.dataset.rail < 0 ? rail.scrollLeft < 4 : rail.scrollLeft > m - 4) }); rail.classList.toggle('fl', rail.scrollLeft > 4); rail.classList.toggle('fr', rail.scrollLeft < m - 4) };
  rail.addEventListener('scroll', upd, { passive: true }); new ResizeObserver(upd).observe(rail); upd();
  bs.forEach((b) => b.addEventListener('click', () => { const c = rail.firstElementChild, step = c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap || 16) : rail.clientWidth * .8; rail.scrollBy({ left: +b.dataset.rail * Math.max(step, Math.floor(rail.clientWidth / step) * step), behavior: reduce ? 'auto' : 'smooth' }) }));
  rail.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); rail.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * 300, behavior: 'smooth' }) } });
}
let typeT;
function typeLoop() {
  const el = $('#typed'); if (!el) return;
  const words = ['cyberpunk tiger with neon eyes', 'kolam pattern in bold orange', 'retro cassette, Tamil lyrics'];
  let w = 0, i = 0, dir = 1; clearTimeout(typeT);
  if (reduce) { el.textContent = words[0]; return }
  const tick = () => { if (!document.body.contains(el)) return; const s = words[w]; i += dir; el.textContent = s.slice(0, i); let d = dir > 0 ? 55 : 25; if (i === s.length) { dir = -1; d = 1800 } if (i === 0 && dir < 0) { dir = 1; w = (w + 1) % words.length; d = 400 } typeT = setTimeout(tick, d) };
  tick();
}
const OFR_OK = (k) => k === 'home' || k === 'p' || k === 'journal' || k === 'post' || k === 'wishlist' || k === 'about' || k.startsWith('shop');
function offerPop() {
  save('ofr', 1);
  sheet(`<div class="ofr" id="ofr"><button type="button" class="ofr-x" data-ofrx aria-label="Close offer">${I('x')}</button><span class="ofr-tag">${I('gift')}Welcome offer</span><div class="ofr-big"><b class="d grad">20%</b><span>OFF<br>your first<br>order</span></div><p class="mut ofr-p">Join the Ink Dapper list for early access to new drops, plus your welcome code right away.</p><form id="ofrf" class="ofr-f" novalidate><label class="sr" for="ofe">Email address</label><input class="inp" id="ofe" type="email" placeholder="you@example.com" autocomplete="email" enterkeyhint="go"><button class="btn p" type="submit">Unlock my code</button><div class="err" id="ofrerr" role="alert"></div></form><ul class="ofr-t"><li>${I('check')}Above ₹500</li><li>${I('check')}Up to ₹200 off</li><li>${I('check')}No spam</li></ul><button type="button" class="ofr-no" data-ofrx>Not now</button></div>`);
  $('#sheet').classList.add('ofrs');
  const f = $('#ofrf'), e = $('#ofe');
  f.addEventListener('submit', (ev) => { ev.preventDefault(); const v = e.value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { $('#ofrerr').textContent = v ? 'That email doesn’t look right. Check it and try again.' : 'Enter your email to get the code.'; e.classList.add('bad'); e.focus(); return } nlSub(v); $('#ofr').innerHTML = `<button type="button" class="ofr-x" data-ofrx aria-label="Close">${I('x')}</button>${nlDone(v, 1)}`; $('#ofr').classList.add('ok'); $('#ofr [data-cpy]')?.focus() });
  e.addEventListener('input', () => { $('#ofrerr').textContent = ''; e.classList.remove('bad') });
}
(() => {
  const force = /[?&]offer\b/.test(location.search);
  if (!force && (load('nl', '') || load('ofr', 0))) return;
  let tries = 0;
  const tryShow = () => {
    if (load('nl', '') && !force) return;
    const busy = document.hidden || $('#scrim')?.classList.contains('on') || $('#sheet')?.classList.contains('on') || $('#srch')?.classList.contains('on') || $('#menu')?.classList.contains('on') || $('#drawer')?.classList.contains('on') || document.activeElement?.matches?.('input,textarea,select');
    if (!OFR_OK(cur) || busy) { if (++tries < 12) setTimeout(tryShow, 8000); return }
    offerPop();
  };
  setTimeout(tryShow, force ? 1200 : 14000);
})();
document.addEventListener('click', async (e) => {
  const x = e.target.closest('[data-ofrx]'); if (x) { if (x.tagName !== 'A') e.preventDefault(); closeAll(); return }
  const c = e.target.closest('[data-cpy]'); if (!c) return;
  const code = c.dataset.cpy; let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true } catch { try { const t = document.createElement('textarea'); t.value = code; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove() } catch {} }
  c.classList.add('dn'); c.querySelector('span').textContent = ok ? 'Copied' : code; setTimeout(() => { c.classList.remove('dn'); c.querySelector('span').textContent = 'Copy' }, 1800);
  toast(ok ? `Code ${code} copied` : `Your code: ${code}`);
});
function nlWire() {
  const f = $('#nlf'); if (!f) return;
  f.addEventListener('submit', (e) => { e.preventDefault(); const v = $('#nle').value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { $('#nlerr').textContent = v ? 'That email doesn’t look right. Check it and try again.' : 'Enter your email to get the code.'; $('#nle').classList.add('bad'); $('#nle').focus(); return } nlSub(v) });
  $('#nle').addEventListener('input', () => { $('#nlerr').textContent = ''; $('#nle').classList.remove('bad') });
}

/* product page */
function pdpInit(id) {
  const p = byId(id); if (!p) return;
  S.seen = [id].concat(S.seen.filter((x) => x !== id)).slice(0, 8); save('seen', S.seen);
  let size = '', q = 1;
  const g = $('#gmain'), figs = $$('figure', g);
  let at = 0; const go = (i) => g.scrollTo({ left: ((i + figs.length) % figs.length) * g.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  $$('[data-g]').forEach((b) => b.addEventListener('click', () => go(at + +b.dataset.g)));
  $('#gfull').addEventListener('click', () => lbox(figs.map((x) => x.querySelector('img').src), at, p.name));
  if (!fine) figs.forEach((x, i) => x.addEventListener('click', () => lbox(figs.map((y) => y.querySelector('img').src), i, p.name)));
  const setI = (i) => { at = i; $('#gcount').textContent = `${i + 1} / ${figs.length}`; $$('#gdots i').forEach((d, k) => d.classList.toggle('on', k === i)); $$('#thumbs button').forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-selected', k === i) }); const th = $$('#thumbs button')[i]; th && th.parentElement.scrollTo({ top: th.offsetTop - 60, left: th.offsetLeft - 60, behavior: 'smooth' }) };
  g.addEventListener('scroll', () => setI(Math.round(g.scrollLeft / g.clientWidth)), { passive: true });
  $$('#thumbs button').forEach((b) => b.addEventListener('click', () => g.scrollTo({ left: +b.dataset.th * g.clientWidth, behavior: 'smooth' })));
  g.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); g.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * g.clientWidth, behavior: 'smooth' }) } });
  if (fine) figs.forEach((f) => { const img = f.querySelector('img'); f.addEventListener('click', () => f.classList.toggle('z')); f.addEventListener('pointermove', (e) => { const r = f.getBoundingClientRect(); img.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%` }); f.addEventListener('pointerleave', () => f.classList.remove('z')) });
  $('#sizes').addEventListener('click', (e) => { const b = e.target.closest('[data-sz]'); if (!b) return; size = b.dataset.sz; $$('#sizes .sz').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b) }); $('#szl').textContent = 'Size ' + size; $('#stsz').textContent = 'Size ' + size });
  $$('[data-q]').forEach((b) => b.addEventListener('click', () => { q = Math.max(1, Math.min(10, q + +b.dataset.q)); $('#qv').textContent = q }));
  const need = () => { if (size) return true; const s = $('#sizes'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); s.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Please pick a size first', 0, 1); return false };
  const add = (src) => { if (!need()) return false; addToBag(p.id, size, q, src || $('#pimg')); [$('#addBag'), $('#addBag2')].forEach((b) => { if (!b) return; clearTimeout(b._t); b.classList.add('added'); b.innerHTML = `${I('check')} Added to bag`; b._t = setTimeout(() => { b.classList.remove('added'); b.innerHTML = `${I('bag')} Add to bag` }, 1600) }); return true };
  $('#sgOpen').addEventListener('click', () => sizeGuide((s) => $(`#sizes [data-sz="${s}"]`)?.click()));
  const pinF = $('#pinF'), pin = $('#pin'), pinR = $('#pinR');
  pin.addEventListener('input', () => (pin.value = pin.value.replace(/\D/g, '')));
  pinF.addEventListener('submit', (e) => { e.preventDefault(); const v = pin.value.trim(); if (!/^[1-8]\d{5}$/.test(v)) { pinR.innerHTML = '<p class="pinerr">Enter a valid 6-digit PIN code</p>'; pin.focus(); return } S.pin = v; save('pin', v); pinR.innerHTML = `<div>${I('truck')}<span>Delivery by <b>${bday(7)} – ${bday(10)}</b></span></div><div>${I('cash')}<span>Cash on delivery available</span></div><div>${I('swap')}<span>Easy exchange on delivery issues</span></div>` });
  if (S.pin) pinF.requestSubmit();
  $('#addBag').addEventListener('click', (e) => add(e.currentTarget));
  $('#addBag2').addEventListener('click', () => add());
  $('#buyNow').addEventListener('click', () => { if (add()) setTimeout(() => (location.hash = 'checkout'), 450) });
  $('#gshare').addEventListener('click', () => shareP(p));
  $$('[data-combo]').forEach((b) => b.addEventListener('click', () => { if (!need()) return; addToBag(p.id, size, +b.dataset.combo, $('#pimg')) }));
  const st = $('#sticky');
  const ab = $('#addBag'); let tk = 0;
  const chk = () => { tk = 0; if (!st.isConnected) return removeEventListener('scroll', onS); st.classList.toggle('on', ab.getBoundingClientRect().bottom < 0) };
  const onS = () => { if (!tk) tk = requestAnimationFrame(chk) };
  addEventListener('scroll', onS, { passive: true }); chk();
}

/* bag actions */
function addToBag(id, s, q = 1, srcEl) {
  const hit = S.bag.find((l) => l.id === id && l.s === s);
  if (hit) hit.q += q; else S.bag.push({ id, s, q });
  persist();
  fly(srcEl, id);
  setTimeout(() => counts('bag'), reduce ? 0 : 650);
  const p = byId(id);
  toast(`<img src="${im(id)}" alt=""><div>${esc(p.name)}<div class="note" style="color:#555">Size ${s} added to bag</div></div><button data-open-bag>View bag</button>`, true);
  if (cur === 'bag') route();
}
function fly(src, id) {
  if (reduce || !src) return;
  const target = [$('#bnav [data-n="bag"]'), $('#openBag')].find((t) => t && t.offsetParent !== null && getComputedStyle(t.closest('.bnav') || t).display !== 'none' && !(t.closest('.bnav')?.classList.contains('away')));
  if (!target) return;
  const a = (src.querySelector?.('img') || src).getBoundingClientRect(), b = target.getBoundingClientRect();
  const el = document.createElement('img'); el.src = im(id); el.className = 'fly'; el.alt = '';
  const w = 72, h = 90;
  Object.assign(el.style, { left: a.left + a.width / 2 - w / 2 + 'px', top: a.top + a.height / 2 - h / 2 + 'px', width: w + 'px', height: h + 'px' });
  document.body.appendChild(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  el.animate([{ transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 120}px) scale(.8) rotate(-12deg)`, opacity: 1, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(.15) rotate(10deg)`, opacity: .3 }], { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => el.remove();
}
function drawer(open) {
  const d = $('#drawer');
  if (open) {
    d.innerHTML = `<div class="dh"><div class="d">YOUR BAG (${bagCount()})</div><button class="ib" data-close aria-label="Close bag">${I('x')}</button></div><div class="db">${S.bag.length ? meter() + bagLines() : empty('bag', 'EMPTY BAG', 'Add a tee and it shows up here.', 'Shop now', '#shop')}</div>${S.bag.length ? `<div class="df"><div style="display:flex;justify-content:space-between;font-weight:800;font-size:18px"><span>Total</span><span>${rs(priceOf().total)}</span></div>${priceOf().multi ? `<div class="note" style="margin-top:-6px;color:var(--ok)">Includes 7% multi-buy discount</div>` : ''}<a class="btn p blk" href="#checkout">Checkout ${I('arrow', 'ar')}</a><a class="btn o blk" href="#bag">View full bag</a></div>` : ''}`;
    menu(false); d.classList.add('on'); d.setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on'); setTimeout(() => d.querySelector('[data-close]').focus(), 50);
  } else { d.classList.remove('on'); d.setAttribute('aria-hidden', 'true') }
}
function sheet(html) {
  const s = $('#sheet');
  s.classList.remove('ofrs'); if (html) { s.innerHTML = `<div class="grab"></div>${html}`; s.classList.add('on'); s.setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on'); setTimeout(() => s.querySelector('button,input')?.focus(), 60) }
  else { s.classList.remove('on'); s.setAttribute('aria-hidden', 'true') }
}
function closeAll() { drawer(false); sheet(false); menu(false); $('#scrim').classList.remove('on'); search(false) }
function quick(id) {
  const p = byId(id);
  sheet(`<div class="sq"><img src="${im(id)}" alt=""><div><span class="lab">${p.label}</span><div style="font-weight:700">${esc(p.name)}</div><div class="pr"><b>${rs(p.price)}</b>${p.mrp ? `<s>${rs(p.mrp)}</s>` : ''}</div></div></div><h2 class="d">PICK YOUR SIZE</h2><p class="note" style="margin:0 0 14px">Oversized fit · S to XXL</p><div class="sizes" id="qsz" role="radiogroup" aria-label="Size">${SIZES.map((s) => `<button class="sz" role="radio" aria-checked="false" data-sz="${s}">${s}</button>`).join('')}</div><div style="display:grid;gap:10px;margin-top:20px"><button class="btn p blk" id="qgo" disabled style="opacity:.5">${I('bag')} Add to bag</button><a class="btn o blk" href="#p-${id}">View full details</a></div>`);
  let sz = '';
  $('#qsz').addEventListener('click', (e) => { const b = e.target.closest('[data-sz]'); if (!b) return; sz = b.dataset.sz; $$('#qsz .sz').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b) }); const g = $('#qgo'); g.disabled = false; g.style.opacity = 1 });
  $('#qgo').addEventListener('click', () => { const src = $(`[data-quick="${id}"]`)?.closest('.pc')?.querySelector('.pc-im img'); closeAll(); addToBag(id, sz, 1, src) });
}
const bday = (n) => { const d = new Date(); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) k++ } return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) };
function sizeGuide(onPick) {
  let unit = 'in', rec = '';
  sheet(`<div class="sgh"><h2 class="d">SIZE GUIDE</h2><div class="ug" id="sgU" role="group" aria-label="Units"><button class="on" data-u="in" aria-pressed="true">in</button><button data-u="cm" aria-pressed="false">cm</button></div></div><p class="note" style="margin:0 0 12px">Oversized tee, garment measurements. “Body” is the chest size of the person wearing it.</p><div class="sgw" id="sgT"></div><div class="fms"><b>Find my size</b><div class="fmr"><input class="inp" id="sgIn" inputmode="decimal" placeholder="Your chest, in inches" aria-label="Your chest in inches"><button class="btn p" id="sgGo" type="button">Suggest</button></div><div id="sgR" class="note" aria-live="polite"></div></div>`);
  const draw = () => { const f = (v) => (unit === 'in' ? v : Math.round(v * 2.54)); $('#sgT').innerHTML = `<table class="sgt"><thead><tr><th scope="col">Size</th><th scope="col">Body</th><th scope="col">Chest</th><th scope="col">Length</th><th scope="col">Shoulder</th><th scope="col">Sleeve</th></tr></thead><tbody>${SG.map((r) => `<tr class="${r[0] === rec ? 'on' : ''}"><th scope="row">${r[0]}</th>${r.slice(1).map((v) => `<td>${f(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>` };
  draw();
  $('#sgU').addEventListener('click', (e) => { const b = e.target.closest('[data-u]'); if (!b) return; unit = b.dataset.u; $$('#sgU button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b) }); draw() });
  const go = () => {
    const c = parseFloat($('#sgIn').value), out = $('#sgR');
    if (!(c >= 28 && c <= 60)) { out.textContent = 'Enter your chest size in inches, for example 38.'; return }
    const r = SG.find((x) => c <= x[1]);
    if (!r) { rec = ''; draw(); out.innerHTML = 'You’re above XL on this chart — pick <b>XXL</b>, or chat with us for exact measurements.'; return }
    rec = r[0]; draw();
    const pick = rec === 'XS' ? 'S' : rec;
    out.innerHTML = `We suggest <b>${pick}</b> for a relaxed oversized fit${rec === 'XS' ? ' (XS isn’t stocked, S runs roomy)' : ''}.${onPick ? ` <button class="lnk" id="sgPick" type="button">Select ${pick}</button>` : ''}`;
    $('#sgPick')?.addEventListener('click', () => { closeAll(); onPick(pick) });
  };
  $('#sgGo').addEventListener('click', go);
  $('#sgIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go() } });
}
function filterSheet() {
  const st = { sort: S.sort, price: S.price, sale: S.sale, clr: [...S.clr], gen: S.gen };
  sheet(`<div class="fs"><div class="fs-h"><h2 class="d">FILTER &amp; SORT</h2><button class="fs-rs" id="freset">${I('reset')} Reset</button></div>
  <div class="fs-g"><h3>Sort by</h3><div class="fs-o">${SORTS.map(([k, l]) => `<button data-fs="${k}">${l}</button>`).join('')}</div></div>
  <div class="fs-g"><h3>Price</h3><div class="fs-o">${PRICES.map(([k, l]) => `<button data-fp="${k}">${l}</button>`).join('')}</div></div>
  <div class="fs-g"><label class="tgl"><div><b>On sale only</b><span>Styles with a discount right now</span></div><input type="checkbox" id="fsale"><i></i></label></div>
  <div class="fs-g"><h3>Colour</h3><div class="fs-cl" id="fscl"></div></div>
  <div class="fs-g"><h3>Gender</h3><div class="fs-o">${[['all', 'All'], ['men', 'Men'], ['women', 'Women']].map(([k, l]) => `<button data-fgn="${k}">${l}</button>`).join('')}</div><p class="note" style="margin:0">Every current style is a unisex fit, so it shows under both.</p></div>
  <div class="fs-g fs-sz"><h3>Sizes</h3><div class="fs-szs">${SIZES.map((s) => `<span>${s}</span>`).join('')}</div><p class="note" style="margin:0">Every style comes in all five sizes.</p></div>
  <button class="btn p blk" id="fgo"></button></div>`);
  const sync = () => {
    $$('[data-fs]').forEach((b) => b.classList.toggle('on', b.dataset.fs === st.sort));
    $$('[data-fp]').forEach((b) => b.classList.toggle('on', b.dataset.fp === st.price));
    $('#fsale').checked = st.sale;
    $$('[data-fgn]').forEach((b) => b.classList.toggle('on', b.dataset.fgn === st.gen));
    const cc = colCounts({ ...S, ...st }); $('#fscl').innerHTML = Object.entries(COLHEX).map(([c, h]) => `<button data-fcl="${c}" class="${st.clr.includes(c) ? 'on' : ''}" aria-pressed="${st.clr.includes(c)}" ${cc[c] || st.clr.includes(c) ? '' : 'disabled'}><i style="background:${h}"></i>${c}<em>${cc[c] || 0}</em></button>`).join('');
    const n = shopRes({ ...S, ...st }).length, g = $('#fgo');
    g.textContent = n ? `Show ${n} ${n === 1 ? 'style' : 'styles'}` : 'No matches — try other filters'; g.disabled = !n;
  };
  $('#sheet .fs').addEventListener('click', (e) => {
    const s = e.target.closest('[data-fs]'), p = e.target.closest('[data-fp]');
    if (s) st.sort = s.dataset.fs; if (p) st.price = p.dataset.fp;
    const cl = e.target.closest('[data-fcl]'), gn = e.target.closest('[data-fgn]');
    if (cl) { const c = cl.dataset.fcl; st.clr = st.clr.includes(c) ? st.clr.filter((x) => x !== c) : st.clr.concat(c) }
    if (gn) st.gen = gn.dataset.fgn;
    if (e.target.closest('#freset')) Object.assign(st, { sort: 'feat', price: 'all', sale: false, clr: [], gen: 'all' });
    if (s || p || cl || gn || e.target.closest('#freset')) sync();
    if (e.target.closest('#fgo')) { Object.assign(S, st); closeAll(); shopGrid() }
  });
  $('#fsale').addEventListener('change', (e) => { st.sale = e.target.checked; sync() });
  sync();
}

/* forms */
function field(id, ok, msg) { const i = $('#' + id); const e = i.closest('.fld').querySelector('.err'); i.classList.toggle('bad', !ok); i.setAttribute('aria-invalid', !ok); e.textContent = ok ? '' : msg; return ok }
function coWire() {
  if (!$('#cof')) return;
  $('#cof').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (id) => $('#' + id).value.trim();
    const oks = [field('ce', /^\S+@\S+\.\S+$/.test(v('ce')), 'Enter a valid email'), field('cp', /^[6-9]\d{9}$/.test(v('cp')), 'Enter a 10-digit mobile number'), field('cn', v('cn').length > 1, 'Enter your full name'), field('ca', v('ca').length > 4, 'Enter your address'), field('cc', v('cc').length > 1, 'Enter your city'), field('cz', /^\d{6}$/.test(v('cz')), 'Enter a 6-digit PIN code'), field('cs', v('cs').length > 1, 'Enter your state')];
    if (oks.includes(false)) { $('.inp.bad')?.focus(); toast('Please fix the highlighted fields', 0, 1); return }
    const pm = $('input[name="pay"]:checked').value;
    S.order = { id: 'ID-' + (20500 + Math.floor(Math.random() * 400)), total: priceOf(pm).total, lines: S.bag.length, name: v('cn').split(' ')[0], pay: $('input[name="pay"]:checked').value, first: S.bag[0].id, count: bagCount(), items: S.bag.map((l) => ({ ...l })), date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), payl: $('input[name="pay"]:checked').value === 'cod' ? 'Cash on delivery' : 'UPI · Razorpay' };
    const prx = priceOf(pm); S.order.pr = prx; S.order.cpn = prx.cpn ? S.cpn : ''; S.order.addr = { name: v('cn'), phone: v('cp'), l1: v('ca'), l2: '', city: v('cc'), state: v('cs'), pin: v('cz') };
    S.placed.unshift({ id: S.order.id, items: S.order.items, total: S.order.total, date: S.order.date, pay: S.order.payl, pr: prx, cpn: S.order.cpn, addr: S.order.addr }); save('placed', S.placed);
    if (prx.cr) { S.crUsed = (S.crUsed || 0) + prx.cr; save('crused', S.crUsed) } S.cpn = ''; S.useCr = false;
    S.bag = []; persist(); counts(); location.hash = 'done';
  });
  ['cp', 'cz'].forEach((id) => $('#' + id).addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, ''))));
  if (S.pin && !$('#cz').value) $('#cz').value = S.pin;
  coExtrasWire();
  $$('input[name="pay"]').forEach((r) => r.addEventListener('change', () => { const pm = r.value; $('#coSum').innerHTML = sumRows(pm); $('#coBtn').innerHTML = pm === 'cod' ? `Place order · ${rs(priceOf('cod').total)} ${I('arrow', 'ar')}` : `${I('lock')} Pay ${rs(priceOf('rzp').total)} securely` }));
}
function ctWire() {
  const f = $('#ctf'), tm = $('#tm');
  f.addEventListener('change', (e) => { if (e.target.name === 'tp') $('#toW').hidden = e.target.value !== 'Order' });
  tm.addEventListener('input', () => { $('#tmc').textContent = `${tm.value.length} / 600` });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const oks = [field('tn', $('#tn').value.trim().length > 1, 'Enter your name'), field('te', /^\S+@\S+\.\S+$/.test($('#te').value.trim()), 'Enter a valid email'), field('tm', tm.value.trim().length > 4, 'Write a short message')];
    if (oks.includes(false)) { $('.inp.bad')?.focus(); return }
    const tp = $('input[name="tp"]:checked').value, oid = $('#to').value.trim(), nm = $('#tn').value.trim();
    const wa = `https://wa.me/919994005696?text=${encodeURIComponent(`Hi Ink Dapper, this is ${nm} (${$('#te').value.trim()}).\nTopic: ${tp}${tp === 'Order' && oid ? ` · ${oid}` : ''}\n\n${tm.value.trim()}`)}`;
    $('#ctfb').hidden = true;
    const ok = $('#ctok'); ok.hidden = false;
    ok.innerHTML = `<div class="ct-okc"><svg width="44" height="44" viewBox="0 0 32 32" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 16.5 4.5 4.5L23 11.5"/></svg></div><h3 class="d">THANKS, ${esc(nm.split(' ')[0].toUpperCase())}!</h3><p class="mut">Your message is ready. On the live site it goes straight to the support inbox and we reply by email.</p><p class="note" style="margin:0">Preview: nothing was sent from this page.</p><div class="ct-oka"><a class="btn p" href="${wa}" target="_blank" rel="noopener">${I('chat')} Send on WhatsApp instead</a><button class="btn o" type="button" id="ctnew">Write another</button></div>`;
    ok.querySelector('#ctnew').addEventListener('click', () => { f.reset(); $('#tmc').textContent = '0 / 600'; $('#toW').hidden = false; ok.hidden = true; $('#ctfb').hidden = false; $('#tn').focus() });
  });
}

/* search */
function search(open) {
  const s = $('#srch');
  if (!open) { s.classList.remove('on'); return }
  s.classList.add('on'); const i = $('#sq'); i.value = ''; renderSearch(''); setTimeout(() => i.focus(), 60);
}
let sIdx = 0;
function renderSearch(q) {
  const t = q.trim().toLowerCase();
  const xs = t ? P.filter((p) => (p.name + ' ' + p.label + ' ' + CATS[p.cat]).toLowerCase().includes(t)) : [];
  sIdx = 0;
  $('#sres').innerHTML = t ? (xs.length ? xs.map((p, i) => `<a href="#p-${p.id}" class="${i ? '' : 'on'}"><img src="${im(p.id)}" alt=""><div class="sn">${esc(p.name)}<span>${CATS[p.cat]}</span></div><b>${rs(p.price)}</b></a>`).join('') : `<div class="hint">No results for “${esc(q)}”. Try “acid” or “black”.</div>`)
    : `${S.rq.length ? `<div class="hint">Recent<div class="chips">${S.rq.map((w) => `<button class="fchip" data-sw="${esc(w)}">${I('clock')}${esc(w)}</button>`).join('')}<button class="fchip lnk" data-rqx>Clear</button></div></div>` : ''}<div class="hint">Popular searches<div class="chips">${['Acid wash', 'Black', 'Oversized', 'Custom', 'Mustard'].map((w) => `<button class="fchip" data-sw="${w}">${w}</button>`).join('')}</div></div><div class="hint">Trending now</div><div class="strend">${best().slice(0, 4).map((p) => `<a href="#p-${p.id}"><img src="${im(p.id)}" alt="" loading="lazy"><span>${esc(p.name)}</span><b>${rs(p.price)}</b></a>`).join('')}</div>`;
}
$('#sq').addEventListener('input', (e) => renderSearch(e.target.value));
$('#sres').addEventListener('click', (e) => {
  if (e.target.closest('[data-rqx]')) { S.rq = []; save('rq', []); renderSearch(''); $('#sq').focus(); return }
  const b = e.target.closest('[data-sw]'); if (b) { $('#sq').value = b.dataset.sw; renderSearch(b.dataset.sw); $('#sq').focus(); return }
  const q = $('#sq').value.trim(); if (e.target.closest('a') && q) { S.rq = [q].concat(S.rq.filter((x) => x.toLowerCase() !== q.toLowerCase())).slice(0, 5); save('rq', S.rq) }
});
$('#srch').addEventListener('click', (e) => { if (e.target.id === 'srch') search(false) });
$('#openSearch').addEventListener('click', () => search(true));
$('#closeSearch').addEventListener('click', () => search(false));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAll();
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName))) { e.preventDefault(); search(true) }
  if ($('#srch').classList.contains('on') && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
    const xs = $$('#sres a'); if (!xs.length) return;
    if (e.key === 'Enter') { e.preventDefault(); xs[sIdx].click(); return }
    e.preventDefault(); sIdx = (sIdx + (e.key === 'ArrowDown' ? 1 : -1) + xs.length) % xs.length; xs.forEach((x, i) => x.classList.toggle('on', i === sIdx)); xs[sIdx].scrollIntoView({ block: 'nearest' });
  }
});

/* global delegated clicks */
document.addEventListener('click', (e) => {
  const t = e.target;
  const w = t.closest('[data-wish]');
  if (w) { e.preventDefault(); const id = w.dataset.wish; const on = !S.wish.has(id); on ? S.wish.add(id) : S.wish.delete(id); persist(); $$(`[data-wish="${id}"]`).forEach((x) => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on) }); counts('wish'); toast(on ? 'Saved to wishlist' : 'Removed from wishlist'); if (cur === 'wishlist' && !on) route(); return }
  const qa = t.closest('[data-quick]'); if (qa) { e.preventDefault(); quick(qa.dataset.quick); return }
  if (t.closest('[data-tab]')) { S.tab = t.closest('[data-tab]').dataset.tab; latest(); return }
  if (t.closest('[data-cat]')) { S.tab = t.closest('[data-cat]').dataset.cat; shopGrid(); return }
  if (t.closest('#openFilter')) { filterSheet(); return }
  if (t.closest('#openMenu')) { $('#menu').classList.contains('on') ? closeAll() : menu(true); return }
  const pt = t.closest('[data-pt]'); if (pt) { S.ptab = pt.dataset.pt; ptab(); return }
  const ot = t.closest('[data-ot]'); if (ot) { S.otab = ot.dataset.ot; olist(); return }
  const jp = t.closest('[data-jump]'); if (jp) { $('#' + jp.dataset.jump)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return }
  const wr = t.closest('[data-wrev]'); if (wr) { revSheet(wr.dataset.wrev || RV.p); return }
  const hp = t.closest('[data-rhelp]'); if (hp) { const id = hp.dataset.rhelp, on = !S.help[id]; if (on) S.help[id] = 1; else delete S.help[id]; save('help', S.help); hp.classList.toggle('on', on); hp.setAttribute('aria-pressed', on); hp.querySelector('span').textContent = on ? 'You found this helpful' : 'Helpful?'; return }
  const rph = t.closest('[data-rph]'); if (rph) { const r = S.rev.find((x) => x.id === rph.dataset.rph); if (r) lbox(r.ph, +rph.dataset.i, 'Customer photo'); return }
  const rd = t.closest('[data-rdel]'); if (rd) { S.rev = S.rev.filter((x) => x.id !== rd.dataset.rdel); save('rev', S.rev); toast('Review deleted'); route2(); return }
  const rvf = t.closest('[data-rvf]'); if (rvf) { if ($('#rvlist')) { RV.f = rvf.dataset.rvf; rvList() } else if (cur.startsWith('p-')) location.hash = 'reviews-' + cur.slice(2); return }
  const oc = t.closest('[data-ocan]'); if (oc) { oActSheet(oc.dataset.ocan, 'cancel'); return }
  const orr = t.closest('[data-oret]'); if (orr) { oActSheet(orr.dataset.oret, 'return'); return }
  const tr = t.closest('[data-track]'); if (tr) { const o = allOrders().find((x) => x.id === tr.dataset.track); tr.classList.add('spin'); setTimeout(() => { tr.classList.remove('spin'); toast(`${o.id} · ${oAct(o) ? (oAct(o).k === 'cancel' ? 'Cancel requested' : 'Return requested') : STEPS[o.st]} · up to date`) }, 650); return }
  const rc = t.closest('[data-rcpt]'); if (rc) { printReceipt(rc.dataset.rcpt); return }
  const shc = t.closest('[data-shc]'); if (shc) { (navigator.clipboard ? navigator.clipboard.writeText(shc.dataset.shc) : Promise.reject()).then(() => toast(shc.dataset.shm || 'Link copied'), () => toast('Couldn’t copy here — long-press the link instead', 0, 1)); return }
  const ag = t.closest('[data-again]'); if (ag) { const o = allOrders().find((x) => x.id === ag.dataset.again); o.items.forEach((l) => addToBag(l.id, l.s, l.q, ag)); return }
  if (t.closest('#openBag') || t.closest('[data-open-bag]')) { drawer(true); return }
  if (t.closest('[data-close]') || t.id === 'scrim') { closeAll(); return }
  const lq = t.closest('[data-lq]'); if (lq) { const l = S.bag[+lq.dataset.lq]; l.q = Math.max(1, Math.min(10, l.q + +lq.dataset.d)); persist(); counts(); refreshBag(); return }
  const rm = t.closest('[data-rm]'); if (rm) { const i = +rm.dataset.rm; const [gone] = S.bag.splice(i, 1); persist(); counts(); refreshBag(); toast(`Removed ${esc(byId(gone.id).name)}<button data-undo>Undo</button>`, true); lastRemoved = { i, gone }; return }
  if (t.closest('[data-undo]')) { if (lastRemoved) { S.bag.splice(lastRemoved.i, 0, lastRemoved.gone); lastRemoved = null; persist(); counts(); refreshBag() } t.closest('.toast')?.remove(); return }
  if (t.closest('a[href]') && ($('#drawer').classList.contains('on') || $('#menu').classList.contains('on') || $('#sheet').classList.contains('on'))) closeAll();
});
let lastRemoved = null;
function refreshBag() { if (cur === 'bag') { $('#view').innerHTML = bag(); mount('bag', 'bag') } if ($('#drawer').classList.contains('on')) drawer(true) }

/* toasts */
function toast(html, rich, warn) {
  const box = $('#toasts');
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = rich ? html : (warn ? `<span style="display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#f97316;color:#fff;font-weight:800;font-size:13px">!</span>` : `<span style="color:#16a34a;font-weight:800">✓</span>`) + `<div>${esc(html)}</div>`;
  box.appendChild(t);
  while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350) }, rich ? 3800 : 2200);
}

/* motion helpers */
const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target) } }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
function reveal() { $$('[data-r]:not(.in),[data-o]:not(.in)').forEach((el) => io.observe(el)) }
const cio = new IntersectionObserver((es) => es.forEach((en) => { if (!en.isIntersecting) return; cio.unobserve(en.target); const el = en.target, to = +el.dataset.count, t0 = performance.now(), d = reduce ? 1 : 1400; const step = (t) => { const k = Math.min(1, (t - t0) / d); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step) }; requestAnimationFrame(step) }), { threshold: .5 });
function countUp() { $$('[data-count]').forEach((el) => cio.observe(el)) }
function magnet() {
  if (!fine || reduce) return;
  $$('.mag').forEach((b) => { if (b._m) return; b._m = 1; b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px,${(e.clientY - r.top - r.height / 2) * .3}px)` }); b.addEventListener('pointerleave', () => (b.style.transform = '')) });
}
if (fine && !reduce) {
  document.addEventListener('pointermove', (e) => {
    const a = e.target.closest?.('.pc-im'); if (!a) return;
    const r = a.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    a.style.transform = `perspective(800px) rotateY(${(x - .5) * 8}deg) rotateX(${(.5 - y) * 8}deg)`;
    a.style.setProperty('--sx', x * 100 + '%'); a.style.setProperty('--sy', y * 100 + '%');
  }, { passive: true });
  document.addEventListener('pointerout', (e) => { const a = e.target.closest?.('.pc-im'); if (a && !a.contains(e.relatedTarget)) a.style.transform = '' });
}
function confetti() {
  if (reduce) return;
  const c = document.createElement('canvas'); c.id = 'cf'; document.body.appendChild(c);
  const x = c.getContext('2d'), W = (c.width = innerWidth), H = (c.height = innerHeight);
  const cols = ['#f97316', '#f59e0b', '#fbbf24', '#f5f2ed', '#4ade80'];
  const ps = Array.from({ length: 140 }, () => ({ x: W / 2, y: H * .35, vx: (Math.random() - .5) * 14, vy: Math.random() * -14 - 4, s: Math.random() * 6 + 4, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[Math.random() * cols.length | 0] }));
  const t0 = performance.now();
  const f = (t) => { x.clearRect(0, 0, W, H); ps.forEach((p) => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore() }); t - t0 < 2600 ? requestAnimationFrame(f) : c.remove() };
  requestAnimationFrame(f);
}

/* header: blur on scroll, hide on scroll down (phones), progress bar */
let lastY = 0, ticking = false;
addEventListener('scroll', () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    const y = scrollY, hdr = $('#hdr'), max = document.documentElement.scrollHeight - innerHeight;
    hdr.classList.toggle('sc', y > 10);
    $('#prog').style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    lastY = y; ticking = false;
  });
}, { passive: true });

/* image loading: shimmer placeholder until the photo arrives, then a soft develop-in */
const IMQ = 'img:not([src^="data:"]):not([src$=".svg"]):not(.st-ai):not(#teeImg)';
const LQC = {};
function lqOf(src) { const k = (/([\w-]+)\.jpg/.exec(src || '') || [])[1]; if (!k || !window.LQ || !LQ[k]) return ''; return LQC[k] || (LQC[k] = 'url("data:image/svg+xml,' + encodeURIComponent(LQ[k]) + '")') }
/* off-screen = paused: decorative loops and loading shimmers cost nothing until they scroll into view */
const offIO = 'IntersectionObserver' in window ? mkIO((es) => es.forEach((en) => en.target.classList.toggle('ofs', !en.isIntersecting)), '25% 0px 25% 0px') : null;
function offWatch() { if (!offIO) return; offIO.disconnect(); $$('#view > *, .ft, .mqw').forEach((el) => offIO.observe(el)); $$('#view img.iq').forEach((el) => offIO.observe(el)) }
function imgWatch(img) {
  if (!img.getAttribute('src') || !img.matches(IMQ) || img.closest('#boot,.lb-stage,.toast')) return;
  img.classList.remove('iqok', 'iqe');
  if (img.complete) { img.classList.remove('iq'); if (!img.naturalWidth) img.classList.add('iqe'); return }
  img.classList.add('iq'); if (offIO) offIO.observe(img);
  const lq = lqOf(img.getAttribute('src'));
  img.classList.toggle('lq', !!lq);
  if (lq) img.style.setProperty('--lq', lq); else img.style.removeProperty('--lq');
  if (img._iqw) return; img._iqw = 1;
  const unw = () => { if (offIO) offIO.unobserve(img); img.classList.remove('ofs') };
  img.addEventListener('load', () => { if (!img.classList.contains('iq')) return; unw(); img.classList.remove('iq'); img.classList.add('iqok'); setTimeout(() => { if (img.classList.contains('iq')) return; img.classList.remove('iqok', 'lq'); img.style.removeProperty('--lq') }, 1000) });
  img.addEventListener('error', () => { unw(); img.classList.remove('iq', 'iqok'); img.classList.add('iqe') });
}
new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'attributes') { imgWatch(m.target); continue } m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') imgWatch(n); else n.querySelectorAll('img').forEach(imgWatch) }) } }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
document.querySelectorAll('img').forEach(imgWatch);

/* ---------- touch gestures: swipe right = back, swipe left = next, pull down at top = refresh ---------- */
const NAV = { i: 0, max: 0 };
let POS = {}; try { POS = JSON.parse(sessionStorage.getItem('idp_pos') || '{}') } catch {}
const posSave = () => { try { sessionStorage.setItem('idp_pos', JSON.stringify(POS)) } catch {} };
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let posT = 0;
function posFix(want) {
  clearTimeout(posT); let n = 0, user = false;
  const stop = () => { user = true };
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, stop, { once: true, passive: true }));
  const go = () => {
    if (user) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    if (Math.abs(scrollY - Math.min(want, max)) > 2) scrollTo({ top: Math.min(want, max), behavior: 'instant' });
    if (max < want && n++ < 16) posT = setTimeout(go, 120);
  };
  requestAnimationFrame(go);
}
addEventListener('pagehide', () => { POS[NAV.i] = Math.round(scrollY); posSave() });
const navSave = () => { try { sessionStorage.setItem('idp_nav', JSON.stringify({ max: NAV.max })) } catch {} };
try { NAV.max = JSON.parse(sessionStorage.getItem('idp_nav') || '{}').max || 0 } catch {}
if (history.state && typeof history.state.i === 'number') NAV.i = history.state.i; else { NAV.max = 0; history.replaceState({ i: 0 }, '') }
navSave();
addEventListener('hashchange', () => {
  const st = history.state;
  if (st && typeof st.i === 'number') NAV.i = st.i; else { NAV.i += 1; NAV.max = NAV.i; history.replaceState({ i: NAV.i }, '') }
  navSave();
});
const canBack = () => NAV.i > 0 || (cur || 'home') !== 'home';
const canNext = () => NAV.i < NAV.max;
function goBack() { if (NAV.i > 0) history.back(); else location.hash = 'home' }

const swg = document.createElement('div'); swg.className = 'swg'; swg.setAttribute('aria-hidden', 'true');
swg.innerHTML = '<span class="blob"></span><span class="bub"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></span><span class="lab"></span>';
const ptr = document.createElement('div'); ptr.className = 'ptr'; ptr.setAttribute('aria-hidden', 'true');
ptr.innerHTML = '<span class="pc2"><svg class="rg" viewBox="0 0 44 44"><defs><linearGradient id="ptrG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f97316"/><stop offset="1" stop-color="#fbbf24"/></linearGradient></defs><circle class="tk" cx="22" cy="22" r="19.5"/><circle class="ar" cx="22" cy="22" r="19.5"/></svg><span class="ic"><svg class="i1" viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg><svg class="i2" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg><svg class="i3" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span></span><span class="tip"></span>';
document.body.append(swg, ptr);

const PTH = 78; let ptrBusy = false;
const gBusy = () => $('#scrim.on,#srch.on,#menu.on,.lbox,#boot,.fly');
function gHoriz(el) {
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.matches('input,textarea,select,[contenteditable],canvas,#rack,.st-tee,.st-sel,[data-noswipe]')) return true;
    if (el.scrollWidth > el.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}
function gVert(el) {
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.matches('.st-tee,.chb,[data-nopull]')) return true;
    if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return true;
  }
  return false;
}
const buzz = () => { try { navigator.vibrate && navigator.vibrate(9) } catch {} };
const hdrH = () => { const h = $('#hdr'); if (!h || document.body.classList.contains('authm')) return 0; const r = h.getBoundingClientRect(); return Math.max(0, r.bottom) };

let G = null;
document.addEventListener('touchstart', (e) => {
  if (G || e.touches.length !== 1 || gBusy() || ptrBusy) { G = null; return }
  const t = e.touches[0], tg = e.target;
  G = { x0: t.clientX, y0: t.clientY, t0: performance.now(), mode: '', sw: !gHoriz(tg), pull: scrollY <= 0 && !gVert(tg), p: 0, armed: false, lx: t.clientX, lt: performance.now(), vx: 0 };
}, { passive: true });

document.addEventListener('touchmove', (e) => {
  if (!G) return;
  if (e.touches.length !== 1) { gCancel(); return }
  const t = e.touches[0], dx = t.clientX - G.x0, dy = t.clientY - G.y0, now = performance.now();
  G.vx = (t.clientX - G.lx) / Math.max(1, now - G.lt); G.lx = t.clientX; G.lt = now;
  if (!G.mode) {
    if (Math.hypot(dx, dy) < 10) return;
    if (G.sw && Math.abs(dx) > Math.abs(dy) * 1.4) {
      G.mode = 'sw'; G.dir = dx > 0 ? 'back' : 'next'; G.ok = G.dir === 'back' ? canBack() : canNext();
      swg.className = 'swg on ' + (G.dir === 'back' ? 'l' : 'r') + (G.ok ? '' : ' no');
      swg.querySelector('path').setAttribute('d', G.dir === 'back' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7');
      swg.querySelector('.lab').textContent = G.ok ? (G.dir === 'back' ? 'Back' : 'Next') : (G.dir === 'back' ? 'No previous page' : 'No next page');
    } else if (G.pull && dy > 0 && dy > Math.abs(dx) * 1.2 && scrollY <= 0) {
      G.mode = 'pull'; G.hh = hdrH(); ptr.className = 'ptr on'; ptr.querySelector('.tip').textContent = 'Pull to refresh';
    } else { G.mode = 'none'; return }
  }
  if (G.mode === 'sw') {
    e.preventDefault();
    const raw = Math.abs(dx) / Math.min(innerWidth * .34, 170);
    const p = G.ok ? Math.min(1, raw) : Math.min(.75, raw * .75);
    G.p = p; swg.style.top = Math.min(innerHeight - 90, Math.max(90, t.clientY)) + 'px'; swg.style.setProperty('--p', p.toFixed(3));
    const arm = G.ok && raw >= 1;
    if (arm !== G.armed) { G.armed = arm; swg.classList.toggle('go', arm); if (arm) buzz() }
  } else if (G.mode === 'pull') {
    if (dy <= 0) { gHide(); G.mode = 'none'; return }
    e.preventDefault();
    const d = dy * .5, p = d / PTH;
    const travel = G.hh + 72, y = p <= 1 ? travel * p : travel + (d - PTH) * .35;
    G.p = p; ptr.style.setProperty('--p', Math.min(1.3, p).toFixed(3)); ptr.style.setProperty('--y', Math.min(travel + 60, y) + 'px');
    const arm = p >= 1;
    if (arm !== G.armed) { G.armed = arm; ptr.classList.toggle('go', arm); ptr.querySelector('.tip').textContent = arm ? 'Release to refresh' : 'Pull to refresh'; if (arm) buzz() }
  }
}, { passive: false });

function gHide() {
  swg.classList.add('out'); setTimeout(() => { if (!G || G.mode !== 'sw') { swg.className = 'swg'; swg.style.setProperty('--p', 0) } }, 300);
  if (!ptrBusy) { ptr.classList.add('back'); ptr.style.setProperty('--y', '0px'); ptr.style.setProperty('--p', 0); setTimeout(() => { if (!ptrBusy && (!G || G.mode !== 'pull')) ptr.className = 'ptr' }, 450) }
}
function gCancel() { if (G && G.mode && G.mode !== 'none') gHide(); G = null }

document.addEventListener('touchend', () => {
  if (!G) return; const g = G; G = null;
  if (g.mode === 'sw') {
    const flick = g.ok && Math.abs(g.vx) > .55 && g.p > .35 && Math.sign(g.vx) === (g.dir === 'back' ? 1 : -1);
    if (g.ok && (g.armed || flick)) {
      swg.classList.add('go'); swg.style.setProperty('--p', 1);
      document.documentElement.classList.add(g.dir === 'back' ? 'vtb' : 'vtf');
      setTimeout(() => { g.dir === 'back' ? goBack() : history.forward(); gHide() }, 90);
      setTimeout(() => document.documentElement.classList.remove('vtb', 'vtf'), 900);
    } else gHide();
  } else if (g.mode === 'pull') {
    if (g.armed) ptrRun(g.hh); else gHide();
  }
}, { passive: true });
document.addEventListener('touchcancel', gCancel, { passive: true });

function ptrRun(hh) {
  ptrBusy = true;
  ptr.className = 'ptr on back go run'; ptr.style.setProperty('--p', 1); ptr.style.setProperty('--y', (hh + 72) + 'px');
  ptr.querySelector('.tip').textContent = 'Refreshing';
  const t0 = performance.now();
  Promise.resolve(softRefresh()).catch(() => {}).then(() => {
    setTimeout(() => {
      ptr.className = 'ptr on back ok'; ptr.querySelector('.tip').textContent = 'Up to date';
      setTimeout(() => { ptrBusy = false; gHide() }, 750);
    }, Math.max(0, 900 - (performance.now() - t0)));
  });
}
/* soft refresh: re-render the current page in place (the real app re-fetches products, bag and orders here) */
function softRefresh() { const keep = cur; cur = ''; route(); if (!cur) cur = keep }

/* ---------- back to top: floating progress ring + footer button ---------- */
(() => {
  const b = document.createElement('button');
  b.className = 'totop'; b.id = 'totop'; b.type = 'button'; b.setAttribute('aria-label', 'Back to top');
  b.innerHTML = `<span class="tt-r"></span><span class="tt-i">${I('arrow')}</span>`;
  document.body.appendChild(b);
  let raf = 0, footIn = false;
  const upd = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, scrollY / max) : 0;
    b.style.setProperty('--sp', p.toFixed(4));
    b.classList.toggle('on', scrollY > Math.max(600, innerHeight * .9) && !footIn && cur !== 'swipe');
  };
  addEventListener('scroll', () => { raf || (raf = requestAnimationFrame(upd)) }, { passive: true });
  addEventListener('resize', upd);
  const ft = $('.fb');
  if (ft && 'IntersectionObserver' in window) new IntersectionObserver(([e]) => { footIn = e.isIntersecting; upd() }).observe(ft);
  const goTop = (e) => {
    e && e.preventDefault();
    buzz();
    b.classList.add('fly'); setTimeout(() => b.classList.remove('fly'), 650);
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => { const h = $('#view'); h && h.focus({ preventScroll: true }) }, 700);
  };
  b.addEventListener('click', goTop);
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-top]'); if (a) goTop(e) });
  addEventListener('hashchange', () => setTimeout(upd, 400));
  upd();
})();

/* ---------- Style Swipe: swipe right to save, left to skip, reveal your vibe ---------- */
const VIBES = {
  acid: ['THE STREET ALCHEMIST', 'Bold fades and one-of-one energy. You like tees that look lived-in from day one.', '#shop-acid', 'Shop acid wash'],
  solid: ['THE CLEAN MINIMALIST', 'Clean colours, sharp silhouettes. Your fit does the talking without shouting.', '#shop-solid', 'Shop solids'],
  custom: ['THE STATEMENT MAKER', 'Graphics that start conversations. You wear your story on your chest.', '#shop-custom', 'Shop custom prints'],
  none: ['THE TOUGH CRITIC', 'Nothing made the cut — so make your own. Describe a design and we’ll print it.', '#ai', 'Open AI Designer']
};
const swOrder = () => { const by = (c) => P.filter((p) => p.cat === c); const a = by('acid'), s = by('solid'), c = by('custom'), out = []; for (let i = 0; out.length < P.length; i++) [a[i], s[i], c[i], s[i + 3]].forEach((p) => p && !out.includes(p) && out.push(p)); return out };
let SW = null;
function swipe() {
  SW = { deck: swOrder(), i: 0, hist: [], photo: {} };
  return `<section class="w ph sw-h">${crumb('<span>Style Swipe</span>')}<div class="sw-top"><span class="chip"><i></i>STYLE SWIPE</span><h1 class="d">FIND YOUR <span class="grad">VIBE</span></h1><p class="mut">Swipe right to save, left to skip. Tap the photo to see more angles.</p></div></section>
  <section class="w sw-b"><div class="sw-wrap" id="sww" data-noswipe data-nopull>
    <div class="sw-bar"><div class="sw-prog"><i id="swpb"></i></div><span id="swc"></span></div>
    <div class="sw-deck" id="swd" aria-live="polite"></div>
    <div class="sw-ctl" id="swctl">
      <button class="sw-k nope" id="swNo" type="button" aria-label="Skip">${I('x')}</button>
      <button class="sw-k sm" id="swUn" type="button" aria-label="Undo last swipe" disabled>${I('undo')}</button>
      <button class="sw-k sm" id="swIn" type="button" aria-label="View product details">${I('eye')}</button>
      <button class="sw-k like" id="swYes" type="button" aria-label="Save to wishlist">${I('heart')}</button>
    </div>
    <p class="sw-hint" id="swh"><span>${I('left')} Skip</span><i></i><span>Save ${I('right')}</span></p>
  </div></section>`;
}
const swCard = (p, depth) => {
  const k = SW.photo[p.id] || 1;
  const t = document.createElement('template');
  t.innerHTML = `<article class="swc d${depth} new" data-id="${p.id}"><div class="swc-c">
    <div class="swc-ph">${Array.from({ length: p.n }, (_, j) => `<i class="${j + 1 === k ? 'on' : ''}"></i>`).join('')}</div>
    <img src="${im(p.id, k)}" alt="${esc(p.name)}" draggable="false"><i class="glr" aria-hidden="true"></i>
    <span class="swc-st like">SAVE</span><span class="swc-st nope">SKIP</span>
    <div class="swc-in"><span class="swc-tag"><i style="background:${HEX[p.id] || '#f97316'}"></i>${p.label}</span><h2 class="d">${esc(cname(p))}</h2>
      <div class="swc-row"><b>${rs(p.price)}</b>${p.mrp ? `<s>${rs(p.mrp)}</s><em>${off(p)}% off</em>` : ''}</div><small>${esc(p.fit)}</small></div>
  </div></article>`;
  const el = t.content.firstElementChild; swDrag(el); return el;
};
const swTop = () => $('#swd .swc.d0');
const swHot = (p) => { $('#swYes')?.classList.toggle('hot', p > .55); $('#swNo')?.classList.toggle('hot', p < -.55) };
function swDraw() {
  const d = $('#swd'); if (!d) return;
  const left = SW.deck.slice(SW.i, SW.i + 3);
  $('#swpb').style.width = (SW.i / SW.deck.length) * 100 + '%';
  $('#swc').textContent = SW.i < SW.deck.length ? `${SW.i + 1} / ${SW.deck.length}` : 'Done';
  $('#swUn').disabled = !SW.hist.length;
  clearTimeout(SW.rt);
  if (!left.length) { SW.rt = setTimeout(swResult, reduce ? 0 : 420); return }
  if (d.querySelector('.sw-res')) d.innerHTML = '';
  $('#sww').classList.remove('fin');
  d.style.setProperty('--pr', 0); swHot(0);
  [...d.querySelectorAll('.swc:not(.out)')].forEach((el) => { if (!left.some((p) => p.id === el.dataset.id)) el.remove() });
  left.forEach((p, j) => {
    let el = d.querySelector(`.swc[data-id="${p.id}"]:not(.out)`);
    if (!el) { el = swCard(p, j); d.prepend(el); void el.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('new'))) }
    el.classList.remove('d0', 'd1', 'd2'); el.classList.add('d' + j);
    el.style.transform = ''; el.style.setProperty('--lk', 0); el.style.setProperty('--np', 0);
    j ? el.setAttribute('aria-hidden', 'true') : el.removeAttribute('aria-hidden');
  });
}
function swDrag(card) {
  let on = false, moved = false, x0 = 0, y0 = 0, dx = 0, dy = 0, smp = [];
  const W = () => card.offsetWidth || 300;
  const set = () => {
    card.style.transform = `translate(${dx}px,${dy * .3}px) rotate(${dx / 16}deg)`;
    const p = Math.max(-1, Math.min(1, dx / (W() * .3)));
    card.style.setProperty('--lk', Math.max(0, p)); card.style.setProperty('--np', Math.max(0, -p));
    $('#swd').style.setProperty('--pr', Math.min(1, Math.abs(p))); swHot(p);
  };
  card.addEventListener('pointerdown', (e) => {
    if (e.button || !card.classList.contains('d0')) return;
    on = true; moved = false; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; smp = [[e.clientX, performance.now()]];
    try { card.setPointerCapture(e.pointerId) } catch {}
    card.classList.add('drag'); $('#swd').classList.add('dragging');
  });
  card.addEventListener('pointermove', (e) => {
    if (!on) return;
    dx = e.clientX - x0; dy = e.clientY - y0; if (Math.hypot(dx, dy) > 8) moved = true;
    smp.push([e.clientX, performance.now()]); if (smp.length > 12) smp.shift();
    set();
  });
  const end = (e) => {
    if (!on) return; on = false;
    card.classList.remove('drag'); $('#swd').classList.remove('dragging');
    const b = smp[smp.length - 1], a = (b && smp.find((x) => b[1] - x[1] <= 120)) || smp[0];
    const vx = b && a && b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) : 0;
    const flick = Math.abs(vx) > .35 && Math.abs(dx) > 24 && Math.sign(vx) === Math.sign(dx);
    if (Math.abs(dx) > W() * .25 || flick) return swGo(dx > 0 ? 'like' : 'nope', dy, vx);
    card.style.transform = ''; card.style.setProperty('--lk', 0); card.style.setProperty('--np', 0);
    $('#swd').style.setProperty('--pr', 0); swHot(0);
    if (!moved && e.type === 'pointerup') {
      const r = card.getBoundingClientRect(), p = byId(card.dataset.id), k = SW.photo[p.id] || 1;
      const nk = e.clientX - r.left > r.width / 2 ? Math.min(p.n, k + 1) : Math.max(1, k - 1);
      if (nk === k) { card.classList.remove('edge'); void card.offsetWidth; card.classList.add('edge'); return }
      SW.photo[p.id] = nk; card.querySelector('img').src = im(p.id, nk);
      $$('.swc-ph i', card).forEach((x, j) => x.classList.toggle('on', j + 1 === nk));
    }
  };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end); card.addEventListener('lostpointercapture', end);
}
function swGo(act, dy = 0, vx = 0) {
  const card = swTop(), p = SW.deck[SW.i];
  if (!card || !p || card.dataset.id !== p.id) return;
  const was = S.wish.has(p.id);
  if (act === 'like' && !was) { S.wish.add(p.id); persist(); counts('wish') }
  SW.hist.push({ id: p.id, act, was }); buzz();
  const dir = act === 'like' ? 1 : -1, ms = Math.max(260, Math.min(520, 520 - Math.abs(vx) * 120));
  card.classList.remove('d0', 'drag'); card.classList.add('out', act); card.removeAttribute('aria-hidden');
  card.style.setProperty('--lk', dir > 0 ? 1 : 0); card.style.setProperty('--np', dir < 0 ? 1 : 0);
  card.style.transitionDuration = ms + 'ms';
  card.style.transform = `translate(${dir * (innerWidth + 260)}px,${dy * .4 + 60}px) rotate(${dir * 30}deg)`;
  setTimeout(() => card.remove(), ms + 60);
  if (act === 'like') { const h = document.createElement('span'); h.className = 'sw-pop'; h.innerHTML = I('heart'); $('#sww').appendChild(h); setTimeout(() => h.remove(), 900) }
  SW.i++; swDraw();
}
function swUndo() {
  const last = SW.hist.pop(); if (!last) return;
  if (last.act === 'like' && !last.was) { S.wish.delete(last.id); persist(); counts('wish') }
  $$(`#swd .swc.out[data-id="${last.id}"]`).forEach((x) => x.remove());
  SW.i--; swDraw();
  const c = swTop(); if (!c) return;
  c.classList.add('back', last.act); void c.offsetWidth;
  requestAnimationFrame(() => c.classList.remove('back', 'like', 'nope'));
}
function swResult() {
  const liked = SW.hist.filter((h) => h.act === 'like').map((h) => byId(h.id));
  const n = { acid: 0, solid: 0, custom: 0 }; liked.forEach((p) => n[p.cat]++);
  const top = liked.length ? Object.keys(n).sort((a, b) => n[b] - n[a])[0] : 'none';
  const [title, text, href, cta] = VIBES[top];
  save('vibe', { k: top, t: title, n: liked.length });
  $('#sww').classList.add('fin');
  $('#swd').innerHTML = `<div class="sw-res">
    <div class="sw-badge"><span class="sw-orb">${I(top === 'none' ? 'sparkle' : 'heart')}</span><small>YOUR VIBE</small><h2 class="d">${title}</h2><p class="mut">${text}</p></div>
    ${liked.length ? `<div class="sw-mix">${[['acid', 'Acid wash'], ['solid', 'Solid'], ['custom', 'Custom print']].map(([k, l]) => `<div><span>${l}</span><b>${Math.round(n[k] / liked.length * 100)}%</b><i style="--w:${n[k] / liked.length}"></i></div>`).join('')}</div>
    <div class="sw-pal" aria-label="Your colours">${liked.map((p) => `<i style="background:${HEX[p.id] || '#f97316'}" title="${esc(cname(p))}"></i>`).join('')}</div>
    <div class="sw-saved"><div class="sw-sh"><b>${liked.length} saved to your wishlist</b><a href="#wishlist">View all ${I('arrow')}</a></div><div class="sw-th">${liked.slice(0, 8).map((p) => `<a href="#p-${p.id}" aria-label="${esc(p.name)}"><img src="${im(p.id)}" alt="" loading="lazy"></a>`).join('')}</div></div>` : ''}
    <div class="sw-act"><a class="btn p" href="${href}">${cta} ${I('arrow', 'ar')}</a><button class="btn o" type="button" id="swAgain">${I('refresh')} Swipe again</button></div>
  </div>`;
  $('#swc').textContent = 'Done';
  $('#swAgain').addEventListener('click', () => { SW.i = 0; SW.hist = []; SW.photo = {}; swDraw(); $('#sww').scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }) });
  if (liked.length) confetti();
}
function swWire() {
  swDraw();
  $('#swNo').addEventListener('click', () => swGo('nope'));
  $('#swYes').addEventListener('click', () => swGo('like'));
  $('#swUn').addEventListener('click', swUndo);
  $('#swIn').addEventListener('click', () => { const p = SW.deck[SW.i]; if (p) location.hash = 'p-' + p.id });
}
addEventListener('keydown', (e) => {
  if (cur !== 'swipe' || !SW || e.target.closest('input,textarea,select') || gBusy()) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); swGo('like') }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); swGo('nope') }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); swUndo() }
});
ROUTES.swipe = swipe;
ROUTES.reviews = () => reviewsPage('');
ROUTES['shop-sale'] = () => { const x = shop(); S.sale = true; return x };
const swTeaser = () => {
  const v = load('vibe', null), pics = [['green', 1], ['bsolid', 1], ['kaalam', 1]];
  return `<section class="w" style="padding-bottom:clamp(56px,8vw,112px)"><a class="swt" href="#swipe" data-r>
    <div class="swt-c"><span class="chip"><i></i>STYLE SWIPE</span><h2 class="d">SWIPE. SAVE. <span class="grad">SLAY.</span></h2><p class="mut">${P.length} fits, one minute. Swipe right on what you’d wear and we’ll reveal your style vibe.</p>
      ${v ? `<span class="swt-v">${I('sparkle')}<span><small>YOUR VIBE</small><b>${esc(v.t)}</b></span></span>` : ''}
      <span class="btn p">${v ? 'Swipe again' : 'Start swiping'} ${I('arrow', 'ar')}</span></div>
    <div class="swt-s" aria-hidden="true">${pics.map(([id, k], i) => `<span class="swt-k k${i}">${sImg('home-swipe-' + i, 'loading="lazy"')}</span>`).join('')}<span class="swt-b no">${I('x')}</span><span class="swt-b ok">${I('heart')}</span><span class="swt-f">${I('right')}</span></div>
  </a></section>`;
};

/* ---------- motion: gyroscope tilt for the hero drop card + style swipe card ----------
   no UI: starts silently. Android starts at once; iOS asks once on the first tap (system rule).
   No sensor / blocked: finger press-tilt on touch screens, pointer tilt on desktop. */
const MO = { on: false, live: false, tx: 0, ty: 0, gx: 0, gy: 0, g0: null, b0: null, raf: 0, vis: new Set(), io: null };
const moCap = !reduce && 'DeviceOrientationEvent' in window;
if (!reduce) document.documentElement.classList.add('mo-act');
function moTick() {
  MO.raf = 0;
  MO.tx += (MO.gx - MO.tx) * .14; MO.ty += (MO.gy - MO.ty) * .14;
  if (Math.abs(MO.gx - MO.tx) < .0008) MO.tx = MO.gx;
  if (Math.abs(MO.gy - MO.ty) < .0008) MO.ty = MO.gy;
  const m = Math.hypot(MO.tx, MO.ty), tl = m > .003 ? `${(-MO.ty / m).toFixed(4)} ${(MO.tx / m).toFixed(4)} 0 ${(Math.min(1, m) * 12).toFixed(2)}deg` : 'none';
  MO.vis.forEach((el) => { const r = (el.closest('.hero') || el).style; r.setProperty('--tx', MO.tx.toFixed(4)); r.setProperty('--ty', MO.ty.toFixed(4)); r.setProperty('--tilt', tl) });
  if ((MO.tx !== MO.gx || MO.ty !== MO.gy) && MO.vis.size) MO.raf = requestAnimationFrame(moTick);
}
const moKick = () => { if (!MO.raf && MO.vis.size) MO.raf = requestAnimationFrame(moTick) };
function moOri(e) {
  if (e.beta == null || e.gamma == null) return;
  if (!MO.live) {
    MO.live = true; document.documentElement.classList.add('mo-live');
    if (!load('mohint', 0) && MO.vis.size && $('#rack')) { save('mohint', 1); document.documentElement.classList.add('mo-hello'); setTimeout(() => document.documentElement.classList.remove('mo-hello'), 2600) }
  }
  const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  let x = e.gamma, y = e.beta;
  if (a === 90) { x = e.beta; y = -e.gamma } else if (a === -90 || a === 270) { x = -e.beta; y = e.gamma }
  if (MO.g0 === null) { MO.g0 = x; MO.b0 = y }
  MO.g0 += (x - MO.g0) * .006; MO.b0 += (y - MO.b0) * .006;
  MO.gx = clamp((x - MO.g0) / 16, -1, 1); MO.gy = clamp((y - MO.b0) / 16, -1, 1);
  moKick();
}
function moStart() {
  if (MO.on) return; MO.on = true; MO.g0 = null;
  addEventListener('deviceorientation', moOri);
}
if (moCap) {
  const D = window.DeviceOrientationEvent;
  if (typeof D.requestPermission !== 'function') moStart();
  else if (sessionStorage.getItem('idp_mo') !== 'no') {
    const ask = () => {
      removeEventListener('touchend', ask, true);
      Promise.resolve().then(() => D.requestPermission()).then((r) => { if (r === 'granted') moStart(); else sessionStorage.setItem('idp_mo', 'no') }).catch(() => sessionStorage.setItem('idp_mo', 'no'));
    };
    addEventListener('touchend', ask, true);
  }
}
/* fallback tilt: pointer on desktop, finger press on touch screens (only while the gyro is not live) */
const moPtr = (el, press) => {
  if (reduce || el.dataset.mop) return; el.dataset.mop = 1;
  let down = false;
  const aim = (e) => {
    const c = el.querySelector('.rk[data-p="0"],.swc.d0') || el, r = c.getBoundingClientRect();
    MO.gx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) * .8; MO.gy = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1) * .8; moKick();
  };
  const rest = () => { down = false; if (!MO.live) { MO.gx = MO.gy = 0; moKick() } };
  el.addEventListener('pointerdown', (e) => { if (MO.live || !press || e.pointerType === 'mouse') return; down = true; aim(e) });
  el.addEventListener('pointermove', (e) => { if (MO.live) return; if (e.pointerType === 'mouse' ? fine : down) aim(e) });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => el.addEventListener(t, rest));
};
function moMount() {
  if (reduce) return;
  if (MO.io) MO.io.disconnect();
  MO.vis.clear();
  if (!MO.live) { MO.gx = MO.gy = MO.tx = MO.ty = 0 }
  MO.io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) MO.vis.add(en.target); else MO.vis.delete(en.target); moKick() }));
  [['#rack', true], ['#swd', false]].forEach(([s, press]) => { const el = $(s); if (el) { MO.io.observe(el); moPtr(el, press) } });
}

/* ---------- performance: big catalogues (1000s of images) stay smooth ----------
   1. shop grid renders in batches as you scroll (never thousands of cards at once)
   2. images load only when close to the screen; far-away images are released from memory
   3. off-screen cards skip layout/paint (content-visibility) with an exact size estimate
   4. second (hover) photo loads only on hover with a mouse                                   */
const PAGE = () => (VW < 640 ? 12 : 24);
let SGR = { xs: [], n: 0, key: '' };
let RESTORING = false;
const sgKey = () => 'idp_sg:' + [S.tab, S.q, S.price, S.sale, S.sort, S.clr.join(','), S.gen].join('|');
function sgFoot() {
  const f = $('#sgfoot'); if (!f) return;
  const total = SGR.xs.length, left = total - SGR.n;
  f.hidden = !total;
  f.classList.toggle('done', left <= 0);
  f.querySelector('.sgf-sk').innerHTML = left > 0 ? Array.from({ length: Math.min(left, VW < 640 ? 2 : 4) }, () => '<div class="sk-c"><i></i><b></b><b></b></div>').join('') : '';
  f.querySelector('.sgf-t').innerHTML = left > 0 ? `Showing <b>${SGR.n.toLocaleString('en-IN')}</b> of ${total.toLocaleString('en-IN')} styles` : `${I('check')} You’ve seen all ${total.toLocaleString('en-IN')} ${total === 1 ? 'style' : 'styles'}`;
  f.style.setProperty('--sgp', total ? SGR.n / total : 1);
}
const sgCards = (f, t) => SGR.xs.slice(f, t).map((p, i) => card(p, f + i, f + i < (VW < 640 ? 2 : 4))).join('');
/* true virtualization: batches far from the screen keep their exact height but drop every card + photo from the DOM,
   so 2,000 styles cost about the same as 50. They are rebuilt (already revealed) just before they scroll back in. */
const vzIO = 'IntersectionObserver' in window ? mkIO((es) => es.forEach((en) => {
  const b = en.target; if (!b.isConnected) return;
  const vz = b.classList.contains('vz');
  if (en.isIntersecting && vz) {
    b.innerHTML = sgCards(+b.dataset.f, +b.dataset.t);
    b.querySelectorAll('[data-r]').forEach((x) => x.classList.add('in'));
    b.classList.remove('vz'); b.style.height = '';
  } else if (!en.isIntersecting && !vz) {
    b.style.height = b.offsetHeight + 'px'; b.classList.add('vz'); b.textContent = '';
  }
}), '200% 0px 200% 0px') : null;
/* exact height of a not-yet-built batch from the measured card height (same for every card) */
function sgEst(b, n) {
  const h = PCH[pchKey($('#sgrid'))]; if (!h) return 0;
  const cs = getComputedStyle(b), cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length || 1, gap = parseFloat(cs.rowGap) || 0, rows = Math.ceil(n / cols);
  return rows * h + (rows - 1) * gap;
}
function sgMore(k, lazy = false) {
  const g = $('#sgrid'); if (!g || SGR.n >= SGR.xs.length) return;
  const from = SGR.n, to = Math.min(SGR.xs.length, from + k), B = PAGE(), big = S.cols === 1 ? ' big' : '';
  let html = '';
  for (let f = from; f < to; f += B) { const t = Math.min(to, f + B); html += `<div class="grid sgb${big}" data-f="${f}" data-t="${t}">${lazy ? '' : sgCards(f, t)}</div>` }
  g.insertAdjacentHTML('beforeend', html);
  const bs = $$('.sgb', g).filter((b) => +b.dataset.f >= from);
  if (lazy) {
    // restoring deep in the list: build only what is near the screen, size the rest exactly
    const hs = bs.map((b) => sgEst(b, +b.dataset.t - +b.dataset.f));
    if (hs.every(Boolean)) bs.forEach((b, i) => { b.classList.add('vz'); b.style.height = hs[i] + 'px' });
    else bs.forEach((b) => { b.innerHTML = sgCards(+b.dataset.f, +b.dataset.t); b.querySelectorAll('[data-r]').forEach((x) => x.classList.add('in')) });
  }
  if (vzIO) bs.forEach((b) => vzIO.observe(b));
  SGR.n = to;
  try { sessionStorage.setItem(sgKey(), SGR.n) } catch {}
  sgFoot(); reveal(); pcSize(g);
  requestAnimationFrame(sgCheck);
}
/* IntersectionObserver on the document viewport: an explicit root keeps rootMargin working inside iframes too */
function mkIO(cb, margin) {
  try { return new IntersectionObserver(cb, { root: document, rootMargin: margin }) } catch { return new IntersectionObserver(cb, { rootMargin: margin }) }
}
let sgIO = null;
/* sentinel above OR within ~1.5 screens below the viewport → load the next batch (covers flings / scrollbar jumps past it) */
function sgCheck() {
  const s = $('#sgsent'); if (!s || SGR.n >= SGR.xs.length) return;
  if (s.getBoundingClientRect().top < innerHeight + 1400) sgMore(PAGE());
}
function sgWire() {
  const s = $('#sgsent'); if (!s) return;
  if (sgIO) sgIO.disconnect();
  sgIO = mkIO(([en]) => { if (en.isIntersecting) sgMore(PAGE()) }, '100000px 0px 1400px 0px');
  sgIO.observe(s);
}
let sgRaf = 0;
addEventListener('scroll', () => { if (!sgRaf && SGR.n < SGR.xs.length) sgRaf = requestAnimationFrame(() => { sgRaf = 0; sgCheck() }) }, { passive: true });
/* exact placeholder height for skipped cards so the scrollbar and scroll-restore stay accurate */
let PCH = {}; try { PCH = JSON.parse(sessionStorage.getItem('idp_pch')) || {} } catch {}

const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 600 }) : setTimeout(fn, 120));
const pchKey = (g) => VW + '|' + (g.id || '') + '|' + (g.id === 'sgrid' ? S.cols === 1 : g.classList.contains('big'));
const shown = (c) => { const k = c.querySelector('.pc-b'); return !k || !k.checkVisibility || k.checkVisibility({ contentVisibilityAuto: true }) };
function pcSize(g) {
  const k = pchKey(g);
  if (PCH[k]) { g.style.setProperty('--pch', PCH[k] + 'px'); return }
  idle(() => {
    if (!g.isConnected || PCH[k]) return;
    const ih = innerHeight; let c = null;
    for (const [x, y] of [[.5, .5], [.25, .35], [.75, .65]]) { const e = document.elementFromPoint(innerWidth * x, ih * y), p = e && e.closest && e.closest('.pc'); if (p && g.contains(p)) { c = p; break } }
    if (!c) { const f = g.querySelector('.pc'), r = f && f.getBoundingClientRect(); if (f && r.bottom > 0 && r.top < ih) c = f }
    if (!c || !shown(c)) return;
    const h = c.offsetHeight; if (h < 50 || h === PCH[k]) return;
    PCH[k] = h; g.style.setProperty('--pch', h + 'px');
    try { sessionStorage.setItem('idp_pch', JSON.stringify(PCH)) } catch {}
  });
}
let pcRT = 0;
addEventListener('resize', () => { clearTimeout(pcRT); pcRT = setTimeout(() => { $$('#view .grid:not(.sgb):not(.sgf-sk),#sgrid').forEach(pcSize); requestAnimationFrame(() => requestAnimationFrame(() => $$('#sgrid .sgb.vz').forEach((x) => { const h = sgEst(x, +x.dataset.t - +x.dataset.f); if (h) x.style.height = h + 'px' }))) }, 150) });
addEventListener('scrollend', () => { const g = $('#sgrid'); if (g) pcSize(g) });
/* release photos that are far away (≈3 screens); bring them back before they are seen */
const farIO = 'IntersectionObserver' in window ? mkIO((es) => es.forEach((en) => {
  en.target.querySelectorAll('img').forEach((im) => {
    if (en.isIntersecting) { if (im.dataset.rs) { im.src = im.dataset.rs; delete im.dataset.rs } }
    else { const s = im.getAttribute('src'); if (s && !s.startsWith('data:') && !im.classList.contains('alt')) { im.dataset.rs = s; im.removeAttribute('src') } }
  });
}), '300% 0px 300% 0px') : null;
function pcWatch(root) {
  if (!farIO) return;
  root.querySelectorAll('.pc:not([data-fw])').forEach((c) => { c.dataset.fw = 1; farIO.observe(c) });
}
/* hover photo: only fetched when a mouse actually hovers the card */
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const a = e.target.closest && e.target.closest('.pc-im'); if (!a) return;
  const alt = a.querySelector('img.alt[data-src]'); if (alt) { alt.src = alt.dataset.src; alt.removeAttribute('data-src') }
}, { passive: true });
/* any other image added anywhere: decode off the main thread, lazy unless marked urgent */
function imgHints(img) {
  if (!img.hasAttribute('decoding')) img.decoding = 'async';
  if (!img.hasAttribute('loading') && img.getAttribute('fetchpriority') !== 'high' && !img.closest('#boot,.lb-stage')) img.loading = 'lazy';
}
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') imgHints(n); else n.querySelectorAll('img').forEach(imgHints) }))).observe(document.body, { childList: true, subtree: true });

function applyLogo() {
  const u = slot('brand-0').src; if (!u) return;
  document.querySelectorAll('img[data-logo]').forEach((x) => { if (x.getAttribute('src') !== u) x.src = u });
  const f = document.querySelector('link[rel="icon"]'); if (f && f.getAttribute('href') !== u) f.href = u;
}
applyLogo();
addEventListener('storage', (e) => { if (!e.key || /^idp_(si|up)/.test(e.key)) { applyLogo(); softRefresh() } });
$('#apk').href = 'https://inkdapper.com/downloads/inkdapper.apk';
counts();
acctUI();
route();
requestAnimationFrame(() => { window.__inkReady = 1; dispatchEvent(new Event('inkready')) });
}
