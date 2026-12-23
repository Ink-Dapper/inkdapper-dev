// Every storefront section that shows an editorial photo, and the image slots inside it.
// Mirrors frontend-new/newui-v2/design/slots.js (the storefront's own list): keep the two in step.
// The admin "Section Images" page renders from this list, and the storefront reads the chosen
// images by slot id from GET /api/section-images.
// Slot ids must stay stable once the site is live (they are stored in MongoDB).
//
// crop: { m: [w, h] phone aspect, d: [w, h] desktop aspect, min: recommended min width in px,
//         fit?: 'contain' (shown whole, e.g. the logo) — default is 'cover' }
// def:  the storefront's built-in image, relative to the storefront root (e.g. img/blue-4.jpg).
// alt:  the default alt text used when the admin has not written one ('' = decorative photo).

const img = (k) => `img/${k}.jpg`;

const make = (id, page, title, where, note, crop, slots, extra = {}) => {
  const cropBy = extra.cropBy || null;
  return {
    id,
    page,
    title,
    where,
    note,
    crop,
    ...(cropBy ? { cropBy } : {}),
    slots: slots.map(([label, def, alt], i) => ({
      id: `${id}-${i}`,
      label,
      def,
      alt,
      crop: (cropBy && cropBy[i]) || crop,
    })),
  };
};

export const BLOG_CATS = ['Style Guide', 'Custom', 'Fit Guide', 'Culture', 'Printing', 'Bulk', 'Gifting'];

export const SECTIONS = [
  make('home-hero', 'Home', 'Hero · Drop rack', 'First thing on the home page',
    'The swipeable drop cards. Each card keeps its product, price and name — only the photo changes here.',
    { m: [2, 3], d: [4, 5], min: 900 },
    [
      ['Drop 01 · Blue Acid Wash', img('blue-4'), 'Blue acid wash oversized tee'],
      ['Drop 02 · Black Solid', img('bsolid-4'), 'Black solid oversized tee'],
      ['Drop 03 · Green Acid Wash', img('green-4'), 'Green acid wash oversized tee'],
      ['Drop 04 · Mustard Solid', img('mustard-4'), 'Mustard solid oversized tee'],
    ]),
  make('home-style', 'Home', 'Shop by style · Find your fit', 'Home, under the trust strip',
    'The three category tiles. Text and style count sit on the lower part of the photo.',
    { m: [4, 5], d: [4, 5], min: 800 },
    [
      ['Acid Wash', img('green-1'), 'Acid wash oversized tees'],
      ['Solid Oversized', img('mustard-2'), 'Solid oversized tees'],
      ['Custom Print', img('kaalam-1'), 'Custom printed graphic tees'],
    ]),
  make('home-ai', 'Home', 'AI Designer · Type it. Wear it.', 'Home, AI Designer promo',
    'The finished-tee photo next to the “Generating art” card.',
    { m: [4, 5], d: [4, 5], min: 700 },
    [['Finished tee', img('bcustom-1'), 'A printed tee made from a design']]),
  make('home-swipe', 'Home', 'Style Swipe · Swipe. Save. Slay.', 'Home, Style Swipe teaser',
    'The three fanned cards. The front card is the one people look at first.',
    { m: [3, 4], d: [3, 4], min: 500 },
    [
      ['Back card', img('green-1'), ''],
      ['Middle card', img('bsolid-1'), ''],
      ['Front card', img('kaalam-1'), ''],
    ]),
  make('home-spot', 'Home', 'Acid wash spotlight · No two alike', 'Home, below Style Swipe',
    'Wide on phones, tall on desktop — set the focus point so the tee stays in view on both.',
    { m: [4, 3], d: [3, 4], min: 1000 },
    [['Spotlight photo', img('bacid-4'), 'Black acid wash tee']]),
  make('about-story', 'About', 'Our story · Made to be seen', 'Top of the About page',
    'The photo tiles in the story grid, between the stats.',
    { m: [4, 3], d: [16, 9], min: 1000 },
    [
      ['Main photo (Vellore)', img('caramel-4'), 'Two friends in Ink Dapper oversized tees'],
      ['Tall photo', img('blue-4'), 'Blue acid wash tee'],
      ['Wide photo', img('kaalam-1'), 'KAALAM oversized graphic tee'],
    ],
    {
      cropBy: [
        { m: [4, 3], d: [5, 4], min: 1000 },
        { m: [1, 2], d: [3, 5], min: 700 },
        { m: [1, 1], d: [3, 1], min: 1200 },
      ],
    }),
  // One cover per BLOG_CATS entry, in the same order.
  make('journal', 'Journal', 'Journal · Story covers', 'Journal page, every story and Home · Style notes',
    'Each story shows the cover of its category: the big featured card, the story cards and the top of the story page.',
    { m: [16, 10], d: [16, 9], min: 1200 },
    [
      ['Style Guide', img('blue-4'), 'Style guide'],
      ['Custom', img('kaalam-2'), 'Custom tees'],
      ['Fit Guide', img('beige-3'), 'Fit guide'],
      ['Culture', img('green-4'), 'Streetwear culture'],
      ['Printing', img('mcustom-1'), 'Tee printing'],
      ['Bulk', img('bsolid-3'), 'Bulk orders'],
      ['Gifting', img('caramel-4'), 'Gifting tees'],
    ]),
  make('brand', 'Brand', 'Brand · Logo', 'Loader, header, menu, sign-in and footer',
    'Square, transparent PNG or SVG works best. It is shown small, so keep it simple.',
    { m: [1, 1], d: [1, 1], min: 256, fit: 'contain' },
    [['Logo', 'img/logo.svg', 'Ink Dapper']]),
];

// slot id -> slot (with its resolved crop), for quick lookups.
export const SLOT_BY_ID = Object.fromEntries(SECTIONS.flatMap((s) => s.slots.map((x) => [x.id, x])));

export const SLOT_IDS = new Set(Object.keys(SLOT_BY_ID));
