{
const SL = window.INK_SLOTS;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICO = {
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg>',
  ck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  bin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
};
const PAGES = ['All', 'Home', 'About', 'Journal', 'Brand'];
const LINK = { Home: 'index.html#home', About: 'index.html#about', Journal: 'index.html#journal', Brand: 'index.html#home' };
const MAX = 10 * 1024 * 1024;

let ST = SL.state(), UP = SL.uploads(), page = 'All', q = '', ED = null, lf = 'all', lq = '';
const dims = {}; UP.forEach((u) => { dims['up:' + u.id] = [u.w, u.h] });
const dim = (u) => dims[u] ? Promise.resolve(dims[u]) : new Promise((r) => { const i = new Image(); i.onload = () => r(dims[u] = [i.naturalWidth, i.naturalHeight]); i.onerror = () => r(dims[u] = [0, 0]); i.src = SL.upUrl(u) });
const rt = (a) => `${a[0]} / ${a[1]}`, rx = (a) => `${a[0]}:${a[1]}`;
const save = () => { if (!SL.wr(SL.K, ST)) { toast('Could not save in this browser', true); return false } return true };
function view(id) {
  const s = SL.BYID[id], c = ST[id], src = c && SL.upUrl(c.u);
  return { s, custom: !!src, u: src ? c.u : s.def, src: src || s.def, x: src ? c.x : 50, y: src ? c.y : 50, alt: c && c.alt ? c.alt : s.alt };
}
const minOf = (s) => s.crop.min || s.sec.crop.min || 800;
function issues(id) {
  const v = view(id), out = []; if (!v.custom) return out;
  const d = dims[v.u]; if (d && d[0] && d[0] < minOf(v.s)) out.push(`Low resolution: ${d[0]}px wide, ${minOf(v.s)}px+ looks sharp`);
  if (!v.alt.trim() && v.s.alt) out.push('Add alt text for Google and screen readers');
  return out;
}
const allIds = () => SL.SECTIONS.flatMap((s) => s.slots.map((x) => x.id));
const usedBy = (u) => allIds().filter((id) => ST[id] && ST[id].u === u);

function stats() {
  const ids = allIds(), cust = ids.filter((id) => view(id).custom).length, att = ids.filter((id) => issues(id).length).length;
  $('#stats').innerHTML = `<div class="stat"><b>${ids.length}</b><span>Photo spots</span></div><div class="stat"><b>${cust}</b><span>Customised</span></div><div class="stat ${att ? 'w' : ''}"><b>${att}</b><span>Need attention</span></div>`;
}
function tabs() {
  $('#tabs').innerHTML = PAGES.map((p) => { const n = p === 'All' ? allIds().length : SL.SECTIONS.filter((s) => s.page === p).reduce((a, s) => a + s.slots.length, 0); return `<button role="tab" aria-selected="${p === page}" class="${p === page ? 'on' : ''}" data-pg="${p}">${p}<em>${n}</em></button>` }).join('');
}
function card(x) {
  const v = view(x.id), cr = v.s.crop, ct = cr.fit === 'contain', is = issues(x.id);
  return `<div class="sc" data-slot="${x.id}">
    <button class="ph ${ct ? 'ct' : ''}" style="aspect-ratio:${rt(cr.m)}" data-edit="${x.id}" aria-label="Change photo: ${esc(v.s.sec.title)}, ${esc(x.label)}"><img src="${esc(v.src)}" alt="" loading="lazy" style="object-position:${v.x}% ${v.y}%"><span class="bd ${v.custom ? 'c' : ''}">${v.custom ? 'Custom' : 'Default'}</span></button>
    <div class="sb"><b>${esc(x.label)}</b><small>Phone ${rx(cr.m)} · Desktop ${rx(cr.d)}</small>
      <div class="wns">${is.map((w) => `<div class="wn">${ICO.warn}<span>${esc(w)}</span></div>`).join('')}</div>
      <div class="acts"><button class="btn sm pri" data-edit="${x.id}">Change</button>${v.custom ? `<button class="btn sm" data-reset="${x.id}">Reset</button>` : ''}</div></div></div>`;
}
function list() {
  const t = q.trim().toLowerCase();
  const secs = SL.SECTIONS.filter((s) => page === 'All' || s.page === page).map((s) => {
    const hit = !t || `${s.title} ${s.where} ${s.page}`.toLowerCase().includes(t);
    return { s, slots: hit ? s.slots : s.slots.filter((x) => x.label.toLowerCase().includes(t)) };
  }).filter((o) => o.slots.length);
  $('#list').innerHTML = secs.length ? secs.map(({ s, slots }) => {
    const n = s.slots.filter((x) => view(x.id).custom).length;
    return `<article class="sec" id="sec-${s.id}"><div class="sh"><div><span class="tag"><b>${s.page}</b>${esc(s.where)}</span><h2>${esc(s.title)}</h2><p>${esc(s.note)}</p></div>
      <div class="sa"><span class="cnt ${n ? 'on' : ''}">${n}/${s.slots.length} custom</span><a class="btn sm" href="${LINK[s.page]}">${ICO.ext}Open on site</a></div></div>
      <div class="slots">${slots.map(card).join('')}</div></article>`;
  }).join('') : `<div class="empty">No section or photo spot matches “${esc(q)}”.</div>`;
  // resolution checks need the real pixel size of custom photos
  allIds().filter((id) => view(id).custom && !dims[view(id).u]).forEach((id) => dim(view(id).u).then(() => { refreshCard(id); stats() }));
}
function refreshCard(id) { const el = $(`.sc[data-slot="${id}"]`); if (el) el.outerHTML = card(SL.BYID[id]) }
function render() { stats(); tabs(); list() }

/* ---------- editor ---------- */
function libItems() {
  const ups = UP.map((u) => ({ u: 'up:' + u.id, src: SL.upUrl('up:' + u.id), name: u.name, kind: 'upload', id: u.id }));
  const prod = SL.LIB.map((l) => ({ u: l.u, src: l.u, name: l.name, kind: 'product' }));
  const t = lq.trim().toLowerCase();
  return [...ups, ...prod].filter((i) => i.src && (lf === 'all' || i.kind === lf) && (!t || i.name.toLowerCase().includes(t)));
}
function libHTML() {
  const xs = libItems();
  if (!xs.length) return `<p class="hint" style="grid-column:1/-1;text-align:center;padding:30px 0">${lf === 'upload' ? 'No uploaded photos yet — use Upload.' : 'No photo matches.'}</p>`;
  return xs.map((i) => { const n = usedBy(i.u).length, on = i.u === ED.u; return `<div class="lt"><button data-pick="${esc(i.u)}" class="${on ? 'on' : ''}" title="${esc(i.name)}" aria-pressed="${on}"><img src="${esc(i.src)}" alt="" loading="lazy"><span>${esc(i.name)}</span></button>${on ? `<i class="ck">${ICO.ck}</i>` : ''}${n ? `<em>Used ${n}×</em>` : ''}${i.kind === 'upload' ? `<button class="del" data-del="${i.id}" aria-label="Delete ${esc(i.name)}">${ICO.bin}</button>` : ''}</div>` }).join('');
}
function edPaint() {
  const src = SL.upUrl(ED.u), pos = `${ED.x}% ${ED.y}%`;
  $('#stg').src = src; $$('.cf img').forEach((i) => { i.src = src; i.style.objectPosition = pos });
  const fp = $('#fp'); fp.style.left = ED.x + '%'; fp.style.top = ED.y + '%';
  $('#stage').setAttribute('aria-valuetext', `Focus ${Math.round(ED.x)}% across, ${Math.round(ED.y)}% down`);
  $('#rst').hidden = !view(ED.id).custom;
  const d = dims[ED.u], s = SL.BYID[ED.id], low = d && d[0] && d[0] < minOf(s);
  $('#res').innerHTML = d && d[0] ? `${d[0]} × ${d[1]} px${low ? ` · <b style="color:var(--warn)">below ${minOf(s)}px, may look soft</b>` : ''}` : '';
  if (!d) dim(ED.u).then(() => ED && edPaint());
}
function edOpen(id) {
  const v = view(id), s = v.s, cr = s.crop, ct = cr.fit === 'contain' ? 'ct' : '';
  ED = { id, u: v.u, x: v.x, y: v.y, alt: v.alt, back: document.activeElement }; lf = 'all'; lq = '';
  const el = document.createElement('div'); el.className = 'ov'; el.id = 'ov';
  el.innerHTML = `<div class="ed" role="dialog" aria-modal="true" aria-labelledby="edt">
    <div class="eh"><div><small>${s.sec.page} · ${esc(s.sec.title)}</small><h3 id="edt">${esc(s.label)}</h3></div><button class="ib" data-close aria-label="Close">${ICO.x}</button></div>
    <div class="eb">
      <div class="el">
        <div class="stw"><div class="stage" id="stage" tabindex="0" role="slider" aria-label="Focus point — use arrow keys to move"><img id="stg" alt="" draggable="false"><span class="fp" id="fp"></span></div></div>
        <p class="hint">Tap or drag on the photo to mark what must always stay in view. <span id="res"></span></p>
        <div class="crops">
          <figure><div class="cf ${ct}" style="aspect-ratio:${rt(cr.m)};max-width:${Math.min(1, cr.m[0] / cr.m[1]) * 190}px"><img alt=""></div><figcaption>Phone · ${rx(cr.m)}</figcaption></figure>
          <figure><div class="cf ${ct}" style="aspect-ratio:${rt(cr.d)};max-width:${Math.min(2.4, cr.d[0] / cr.d[1]) * 190}px"><img alt=""></div><figcaption>Desktop · ${rx(cr.d)}</figcaption></figure>
        </div>
        <label class="fl">Alt text <small>Describes the photo for Google and screen readers${s.alt ? '' : ' — optional here, the photo is decorative'}</small><input id="alt" maxlength="120" value="${esc(ED.alt)}" placeholder="${esc(s.alt || 'Leave empty for a decorative photo')}"></label>
      </div>
      <div class="er">
        <div class="lh"><b>Choose a photo</b><button class="btn sm or" id="upb">${ICO.up}Upload</button><input id="file" type="file" accept="image/jpeg,image/png,image/webp${ct ? ',image/svg+xml' : ''}" hidden></div>
        <div class="drop" id="drop">Drop a photo here · JPG, PNG or WebP up to 10 MB · ${minOf(s)}px+ wide looks sharp</div>
        <div class="lf"><div class="chips" id="lfc">${[['all', 'All'], ['upload', 'Uploaded'], ['product', 'Product photos']].map(([k, l]) => `<button data-lf="${k}" class="${k === lf ? 'on' : ''}">${l}</button>`).join('')}</div><input id="lq" type="search" placeholder="Search photos" aria-label="Search photos"></div>
        <div class="lg" id="lg">${libHTML()}</div>
      </div>
    </div>
    <div class="ef"><button class="btn" id="rst">Reset to default</button><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="sv">Save</button></div>
  </div>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  edPaint(); wireEd(el); $('#sv').focus({ preventScroll: true });
}
function edClose() { const o = $('#ov'); if (!o) return; o.remove(); document.body.style.overflow = ''; const b = ED && ED.back; ED = null; if (b && b.isConnected) b.focus({ preventScroll: true }) }
function wireEd(el) {
  const stage = $('#stage');
  const aim = (e) => { const r = $('#stg').getBoundingClientRect(); ED.x = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100))); ED.y = Math.round(Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100))); edPaint() };
  stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); aim(e) });
  stage.addEventListener('pointermove', (e) => { if (stage.hasPointerCapture(e.pointerId)) aim(e) });
  stage.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (!k) return; e.preventDefault(); ED.x = Math.min(100, Math.max(0, ED.x + k[0])); ED.y = Math.min(100, Math.max(0, ED.y + k[1])); edPaint() });
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-close]')) return edClose();
    const p = e.target.closest('[data-pick]'); if (p) { ED.u = p.dataset.pick; ED.x = 50; ED.y = 50; $('#lg').innerHTML = libHTML(); edPaint(); return }
    const d = e.target.closest('[data-del]'); if (d) return delUpload(d.dataset.del);
    const f = e.target.closest('[data-lf]'); if (f) { lf = f.dataset.lf; $$('#lfc button').forEach((b) => b.classList.toggle('on', b === f)); $('#lg').innerHTML = libHTML() }
  });
  $('#lq').addEventListener('input', (e) => { lq = e.target.value; $('#lg').innerHTML = libHTML() });
  $('#alt').addEventListener('input', (e) => { ED.alt = e.target.value });
  $('#upb').addEventListener('click', () => $('#file').click());
  $('#file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) upload(f) });
  const dz = $('#drop');
  ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('on') }));
  ['dragleave', 'drop'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove('on') }));
  dz.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) upload(f) });
  $('#sv').addEventListener('click', () => {
    const s = SL.BYID[ED.id], prev = ST[ED.id], alt = ED.alt.trim();
    if (ED.u === s.def && ED.x === 50 && ED.y === 50 && (!alt || alt === s.alt)) delete ST[ED.id];
    else ST[ED.id] = { u: ED.u, x: ED.x, y: ED.y, alt: alt === s.alt ? '' : alt, t: Date.now() };
    if (!save()) return;
    const id = ED.id; edClose(); render(); flash(id);
    toast(`${s.label} saved — live on the site`, false, () => { if (prev) ST[id] = prev; else delete ST[id]; save(); render(); flash(id) });
  });
  $('#rst').addEventListener('click', () => { const id = ED.id; edClose(); reset(id) });
}
function reset(id) {
  const prev = ST[id]; if (!prev) return; delete ST[id]; if (!save()) return; render(); flash(id);
  toast(`${SL.BYID[id].label} is back to the default photo`, false, () => { ST[id] = prev; save(); render(); flash(id) });
}
function flash(id) { const el = $(`.sc[data-slot="${id}"]`); if (el) { el.animate([{ boxShadow: '0 0 0 3px #f97316' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1200 }) } }

/* uploads: checked, scaled to 1600px and kept as WebP (the real backend does the same with sharp) */
function upload(f) {
  const s = SL.BYID[ED.id], okT = ['image/jpeg', 'image/png', 'image/webp'].concat(s.crop.fit === 'contain' ? ['image/svg+xml'] : []);
  if (!okT.includes(f.type)) return toast('Please choose a JPG, PNG or WebP photo', true);
  if (f.size > MAX) return toast('That photo is over 10 MB — please use a smaller one', true);
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 512, h = img.naturalHeight || 512, k = Math.min(1, 1600 / Math.max(w, h));
      let data = r.result;
      if (f.type !== 'image/svg+xml') { const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); data = c.toDataURL('image/webp', .86); if (!data.startsWith('data:image/webp')) data = c.toDataURL(f.type === 'image/png' ? 'image/png' : 'image/jpeg', .86) }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (!SL.wr('idp_up_' + id, data)) return toast('Preview storage is full — delete an uploaded photo first', true);
      const name = f.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Uploaded photo';
      UP.unshift({ id, name, w, h, t: Date.now() }); SL.wr(SL.KU, UP); dims['up:' + id] = [w, h];
      ED.u = 'up:' + id; ED.x = 50; ED.y = 50; lf = 'all'; $$('#lfc button').forEach((b) => b.classList.toggle('on', b.dataset.lf === 'all'));
      $('#lg').innerHTML = libHTML(); edPaint();
      toast(`Uploaded “${name}” — press Save to use it`);
    };
    img.onerror = () => toast('That file could not be read as a photo', true);
    img.src = r.result;
  };
  r.readAsDataURL(f);
}
function delUpload(id) {
  const u = 'up:' + id, used = usedBy(u);
  if (used.length) return toast(`In use: ${used.map((x) => SL.BYID[x].label).join(', ')}. Change those first.`, true);
  if (ED && ED.u === u) { const v = view(ED.id); ED.u = v.custom && v.u !== u ? v.u : SL.BYID[ED.id].def; ED.x = 50; ED.y = 50 }
  try { localStorage.removeItem('idp_up_' + id) } catch {}
  UP = UP.filter((x) => x.id !== id); SL.wr(SL.KU, UP);
  if (ED) { $('#lg').innerHTML = libHTML(); edPaint() }
  toast('Photo deleted');
}

let tT = 0;
function toast(msg, bad = false, undo = null) {
  $$('.toast').forEach((t) => t.remove()); clearTimeout(tT);
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { t.remove(); undo() };
  document.body.appendChild(t); tT = setTimeout(() => t.remove(), undo ? 6000 : 3800);
}

document.addEventListener('click', (e) => {
  const pg = e.target.closest('[data-pg]'); if (pg) { page = pg.dataset.pg; render(); return }
  const ed = e.target.closest('[data-edit]'); if (ed) return edOpen(ed.dataset.edit);
  const rs = e.target.closest('[data-reset]'); if (rs) return reset(rs.dataset.reset);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ED) edClose() });
$('#q').addEventListener('input', (e) => { q = e.target.value; list() });
addEventListener('storage', () => { ST = SL.state(); UP = SL.uploads(); if (!ED) render() });
const lg = SL.get('brand-0').src; if (lg) $$('img[data-logo]').forEach((i) => { i.src = lg });
render();
}
