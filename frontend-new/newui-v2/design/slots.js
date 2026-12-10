/* Ink Dapper · image slots — single source of truth for every editorial photo on the site.
   The storefront renders each spot from here; the admin "Section Images" page edits it.
   Real app: this list lives in backend/config/sectionSlots.js and the chosen images come from
   GET /api/section-images. In this preview the admin's choices are kept in this browser (localStorage). */
(() => {
  const S = (id, page, title, where, note, crop, slots, extra = {}) => ({ id, page, title, where, note, crop, slots: slots.map(([label, def, alt], i) => ({ id: `${id}-${i}`, label, def, alt })), ...extra });
  const j = (k) => `img/${k}.jpg`;
  const SECTIONS = [
    S('home-hero', 'Home', 'Hero · Drop rack', 'First thing on the home page', 'The swipeable drop cards. Each card keeps its product, price and name — only the photo changes here.',
      { m: [2, 3], d: [4, 5], min: 900 },
      [['Drop 01 · Blue Acid Wash', j('blue-4'), 'Blue acid wash oversized tee'], ['Drop 02 · Black Solid', j('bsolid-4'), 'Black solid oversized tee'], ['Drop 03 · Green Acid Wash', j('green-4'), 'Green acid wash oversized tee'], ['Drop 04 · Mustard Solid', j('mustard-4'), 'Mustard solid oversized tee']]),
    S('home-style', 'Home', 'Shop by style · Find your fit', 'Home, under the trust strip', 'The three category tiles. Text and style count sit on the lower part of the photo.',
      { m: [4, 5], d: [4, 5], min: 800 },
      [['Acid Wash', j('green-1'), 'Acid wash oversized tees'], ['Solid Oversized', j('mustard-2'), 'Solid oversized tees'], ['Custom Print', j('kaalam-1'), 'Custom printed graphic tees']]),
    S('home-ai', 'Home', 'AI Designer · Type it. Wear it.', 'Home, AI Designer promo', 'The finished-tee photo next to the “Generating art” card.',
      { m: [4, 5], d: [4, 5], min: 700 },
      [['Finished tee', j('bcustom-1'), 'A printed tee made from a design']]),
    S('home-swipe', 'Home', 'Style Swipe · Swipe. Save. Slay.', 'Home, Style Swipe teaser', 'The three fanned cards. The front card is the one people look at first.',
      { m: [3, 4], d: [3, 4], min: 500 },
      [['Back card', j('green-1'), ''], ['Middle card', j('bsolid-1'), ''], ['Front card', j('kaalam-1'), '']]),
    S('home-spot', 'Home', 'Acid wash spotlight · No two alike', 'Home, below Style Swipe', 'Wide on phones, tall on desktop — set the focus point so the tee stays in view on both.',
      { m: [4, 3], d: [3, 4], min: 1000 },
      [['Spotlight photo', j('bacid-4'), 'Black acid wash tee']]),
    S('about-story', 'About', 'Our story · Made to be seen', 'Top of the About page', 'The photo tiles in the story grid, between the stats.',
      { m: [4, 3], d: [16, 9], min: 1000 },
      [['Main photo (Vellore)', j('caramel-4'), 'Two friends in Ink Dapper oversized tees'], ['Tall photo', j('blue-4'), 'Blue acid wash tee'], ['Wide photo', j('kaalam-1'), 'KAALAM oversized graphic tee']],
      { cropBy: [{ m: [4, 3], d: [5, 4], min: 1000 }, { m: [1, 2], d: [3, 5], min: 700 }, { m: [1, 1], d: [3, 1], min: 1200 }] }),
    S('journal', 'Journal', 'Journal · Story covers', 'Journal page, every story and Home · Style notes', 'Each story shows the cover of its category: the big featured card, the story cards and the top of the story page.',
      { m: [16, 10], d: [16, 9], min: 1200 },
      [['Style Guide', j('blue-4'), 'Style guide'], ['Custom', j('kaalam-2'), 'Custom tees'], ['Fit Guide', j('beige-3'), 'Fit guide'], ['Culture', j('green-4'), 'Streetwear culture'], ['Printing', j('mcustom-1'), 'Tee printing'], ['Bulk', j('bsolid-3'), 'Bulk orders'], ['Gifting', j('caramel-4'), 'Gifting tees']]),
    S('brand', 'Brand', 'Brand · Logo', 'Loader, header, menu, sign-in and footer', 'Square, transparent PNG or SVG works best. It is shown small, so keep it simple.',
      { m: [1, 1], d: [1, 1], min: 256, fit: 'contain' },
      [['Logo', 'img/logo.svg', 'Ink Dapper']]),
  ];
  const BLOG_CATS = ['Style Guide', 'Custom', 'Fit Guide', 'Culture', 'Printing', 'Bulk', 'Gifting'];
  // product photos the admin can pick without uploading (real app: every product's images)
  const PRODUCTS = [['kaalam', 'KAALAM — Oversized Graphic Tee', 3], ['mcustom', 'Maroon Custom Tees 002', 4], ['bcustom', 'Black Custom Tees 008', 4], ['caramel', 'Caramel Solid Tees', 4], ['beige', 'Beige Solid Tees', 4], ['white', 'White Solid Tees', 4], ['mustard', 'Mustard Solid Tees', 4], ['bsolid', 'Black Solid Tees', 4], ['maroon', 'Maroon Solid Tees', 4], ['blue', 'Blue Acid Wash Tees', 4], ['bacid', 'Black Acid Wash Tees', 4], ['green', 'Green Acid Wash Tees', 4]];
  const LIB = PRODUCTS.flatMap(([id, name, n]) => Array.from({ length: n }, (_, i) => ({ u: j(`${id}-${i + 1}`), name: `${name} · ${i + 1}`, src: 'product' })));
  const BYID = {}; SECTIONS.forEach((s) => s.slots.forEach((x, i) => { BYID[x.id] = { ...x, sec: s, crop: (s.cropBy && s.cropBy[i]) || s.crop } }));

  // ---- preview storage (real app: MongoDB via /api/section-images) ----
  const K = 'idp_si', KU = 'idp_up';
  const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d } catch { return d } };
  const wr = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true } catch { return false } };
  const state = () => rd(K, {});
  const uploads = () => rd(KU, []);
  const upUrl = (u) => { if (!u || !u.startsWith('up:')) return u; try { return localStorage.getItem('idp_up_' + u.slice(3)) || '' } catch { return '' } };
  function get(id) {
    const s = BYID[id]; if (!s) return { src: '', x: 50, y: 50, alt: '', custom: false };
    const c = state()[id], src = c && upUrl(c.u);
    return { src: src || s.def, x: c && src ? c.x : 50, y: c && src ? c.y : 50, alt: (c && c.alt) || s.alt, custom: !!(c && src), fit: s.crop.fit || 'cover' };
  }
  window.INK_SLOTS = { SECTIONS, BYID, LIB, BLOG_CATS, get, state, uploads, upUrl, K, KU, rd, wr };
})();
