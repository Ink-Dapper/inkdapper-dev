import { SectionImageModel, SectionMediaModel } from '../models/sectionImageModel.js';
import productModel from '../models/productModel.js';
import { uploadFile, deleteFile } from '../services/storageService.js';
import { SECTIONS, SLOT_IDS, SLOT_BY_ID } from '../config/sectionSlots.js';

const MAX_WIDTH = 2400; // uploads are scaled down to this width (never up)
const WEBP_QUALITY = 82;
const ALT_MAX = 160;

// sharp is loaded lazily so the API still boots if its native binary is missing;
// in that case uploads are stored as sent and their pixel size is not recorded.
let sharpLib;
const getSharp = async () => {
  if (sharpLib === undefined) {
    try {
      sharpLib = (await import('sharp')).default;
    } catch (error) {
      console.log('sectionImages: sharp unavailable, storing uploads as-is:', error.message);
      sharpLib = null;
    }
  }
  return sharpLib;
};

class BadRequest extends Error {}

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const metaOf = (d) => ({ x: num(d.x, 50), y: num(d.y, 50), alt: d.alt || '' });

// Optional focus value: undefined when not sent, else a number clamped to 0-100 (1 decimal).
const parsePercent = (raw, field) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new BadRequest(`Focus point ${field} must be a number`);
  return Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
};

// Optional alt text: undefined when not sent, else plain single-line text, max ALT_MAX chars.
const parseAlt = (raw) => {
  if (raw === undefined || raw === null) return undefined;
  return String(raw)
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ALT_MAX)
    .trim();
};

// Library = photos uploaded here + photos already on products (read only).
const buildLibrary = async () => {
  const [media, products] = await Promise.all([
    SectionMediaModel.find({}).sort({ createdAt: -1 }).lean(),
    productModel.find({}, { name: 1, image: 1 }).lean(),
  ]);

  const seen = new Set();
  const library = [];

  for (const m of media) {
    if (seen.has(m.url)) continue;
    seen.add(m.url);
    const item = { id: String(m._id), url: m.url, name: m.name || 'Uploaded photo', source: 'upload' };
    if (m.w && m.h) Object.assign(item, { w: m.w, h: m.h });
    library.push(item);
  }
  for (const p of products) {
    for (const url of Array.isArray(p.image) ? p.image : []) {
      if (typeof url !== 'string' || !url || seen.has(url)) continue;
      seen.add(url);
      library.push({ id: '', url, name: p.name || 'Product photo', source: 'product' });
    }
  }
  return library;
};

// Re-encode an upload as WebP (max MAX_WIDTH wide, EXIF orientation applied, metadata stripped).
// Returns { buffer, name, mime, w, h }; w/h are undefined when sharp is not available.
const prepareUpload = async (file, slotCfg) => {
  const sharp = await getSharp();
  if (!sharp) return { buffer: file.buffer, name: file.originalname, mime: file.mimetype };

  const contain = slotCfg.crop.fit === 'contain'; // logos: keep every pixel and the transparency
  let out;
  try {
    out = await sharp(file.buffer, { failOn: 'error' })
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp(contain ? { lossless: true } : { quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new BadRequest('That file could not be read as a photo');
  }
  const base = String(file.originalname || 'photo').replace(/\.[^.]+$/, '') || 'photo';
  return { buffer: out.data, name: `${base}.webp`, mime: 'image/webp', w: out.info.width, h: out.info.height };
};

// GET /api/section-images  (public)
// -> { images: { [slotId]: url }, meta: { [slotId]: { x, y, alt } } }
// `images` is unchanged from the first version (only customised photos). `meta` holds the
// focus point and alt text of every saved slot, including ones that keep the built-in photo.
// The storefront falls back to its built-in image / alt for anything missing.
const listSectionImages = async (_req, res) => {
  try {
    const docs = await SectionImageModel.find({}, { slot: 1, url: 1, x: 1, y: 1, alt: 1, _id: 0 }).lean();
    const images = {};
    const meta = {};
    for (const d of docs) {
      if (!SLOT_IDS.has(d.slot)) continue;
      if (d.url) images[d.slot] = d.url;
      meta[d.slot] = metaOf(d);
    }
    res.set('Cache-Control', 'public, max-age=60');
    res.json({ success: true, images, meta });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message, images: {}, meta: {} });
  }
};

// GET /api/section-images/admin  (admin) -> sections with current images + library
const getSectionImagesAdmin = async (_req, res) => {
  try {
    const [docs, library] = await Promise.all([
      SectionImageModel.find({}, { slot: 1, url: 1, x: 1, y: 1, alt: 1, _id: 0 }).lean(),
      buildLibrary(),
    ]);
    const bySlot = Object.fromEntries(docs.map((d) => [d.slot, d]));
    const sections = SECTIONS.map((s) => ({
      ...s,
      slots: s.slots.map((x) => {
        const d = bySlot[x.id];
        return {
          id: x.id,
          label: x.label,
          def: x.def,
          defAlt: x.alt,
          crop: x.crop,
          url: (d && d.url) || '',
          ...(d ? metaOf(d) : { x: 50, y: 50, alt: '' }),
          saved: !!d,
        };
      }),
    }));
    res.json({ success: true, sections, library });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// POST /api/section-images/set  (admin, multipart)
// body: slot, optional x, y (0-100) and alt, plus one of:
//   - file field "image"  -> new upload (re-encoded to WebP), focus defaults to 50/50
//   - "url" from the library (different from the current one) -> focus defaults to 50/50
//   - neither (or url equal to the current one) -> only x / y / alt change
const setSectionImage = async (req, res) => {
  try {
    const slot = String(req.body.slot || '');
    if (!SLOT_IDS.has(slot)) throw new BadRequest('Unknown image slot');
    const slotCfg = SLOT_BY_ID[slot];

    const x = parsePercent(req.body.x, 'x');
    const y = parsePercent(req.body.y, 'y');
    const alt = parseAlt(req.body.alt);

    const current = await SectionImageModel.findOne({ slot }).lean();
    const curUrl = (current && current.url) || '';
    const reqUrl = String(req.body.url || '').trim();

    let url = curUrl;
    let media = null;
    let newImage = false;

    if (req.file) {
      const up = await prepareUpload(req.file, slotCfg);
      url = await uploadFile(up.buffer, up.name, up.mime, 'sections');
      const name = String(req.file.originalname || '').replace(/\.[^.]+$/, '').slice(0, 60) || 'Uploaded photo';
      const doc = { url, name };
      if (up.w && up.h) Object.assign(doc, { w: up.w, h: up.h });
      const saved = await SectionMediaModel.findOneAndUpdate(
        { url },
        { $setOnInsert: doc },
        { upsert: true, new: true, lean: true }
      );
      media = { id: String(saved._id), url, name, source: 'upload', ...(up.w && up.h ? { w: up.w, h: up.h } : {}) };
      newImage = true;
    } else if (reqUrl && reqUrl !== curUrl) {
      // Only accept an image that is already in the library, never an arbitrary URL.
      const library = await buildLibrary();
      if (!library.some((l) => l.url === reqUrl)) {
        throw new BadRequest('Choose a photo from the library or upload one');
      }
      url = reqUrl;
      newImage = true;
    }

    const next = {
      slot,
      url,
      x: x ?? (newImage || !current ? 50 : num(current.x, 50)),
      y: y ?? (newImage || !current ? 50 : num(current.y, 50)),
      alt: alt ?? (newImage || !current ? '' : current.alt || ''),
    };
    // Alt equal to the slot's default is stored as '' so later default changes still apply.
    if (next.alt === slotCfg.alt) next.alt = '';

    // Built-in photo with centred focus and default alt = nothing to store.
    if (!next.url && next.x === 50 && next.y === 50 && !next.alt) {
      await SectionImageModel.deleteOne({ slot });
      return res.json({ success: true, message: 'Using the default image', slot, url: '', x: 50, y: 50, alt: '', saved: false });
    }

    await SectionImageModel.updateOne({ slot }, { $set: next }, { upsert: true, runValidators: true });
    res.json({ success: true, message: 'Image saved', ...next, saved: true, ...(media ? { media } : {}) });
  } catch (error) {
    if (error instanceof BadRequest) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// DELETE /api/section-images/slot/:slot  (admin) -> back to the built-in default
// (image, focus point and alt text).
const resetSectionImage = async (req, res) => {
  try {
    const slot = String(req.params.slot || '');
    if (!SLOT_IDS.has(slot)) {
      return res.status(400).json({ success: false, message: 'Unknown image slot' });
    }
    await SectionImageModel.deleteOne({ slot });
    res.json({ success: true, message: 'Back to the default image', slot });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// DELETE /api/section-images/library/:id  (admin)
// Removes an uploaded photo. Refused while any slot still uses it.
const deleteLibraryImage = async (req, res) => {
  try {
    const media = await SectionMediaModel.findById(req.params.id);
    if (!media) {
      return res.status(404).json({ success: false, message: 'Photo not found' });
    }
    const inUse = await SectionImageModel.countDocuments({ url: media.url });
    if (inUse > 0) {
      return res.status(409).json({
        success: false,
        message: `This photo is used in ${inUse} place${inUse > 1 ? 's' : ''}. Change those first.`,
      });
    }
    await SectionMediaModel.deleteOne({ _id: media._id });
    await deleteFile(media.url);
    res.json({ success: true, message: 'Photo deleted' });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

export {
  listSectionImages,
  getSectionImagesAdmin,
  setSectionImage,
  resetSectionImage,
  deleteLibraryImage,
};
