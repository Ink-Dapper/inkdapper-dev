import { SectionImageModel, SectionMediaModel } from '../models/sectionImageModel.js';
import productModel from '../models/productModel.js';
import { uploadFile, deleteFile } from '../services/storageService.js';
import { SECTIONS, SLOT_IDS } from '../config/sectionSlots.js';

const toMap = (docs) => Object.fromEntries(docs.map((d) => [d.slot, d.url]));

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
    library.push({ id: String(m._id), url: m.url, name: m.name || 'Uploaded photo', source: 'upload' });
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

// GET /api/section-images  (public) -> { images: { [slotId]: url } }
// The storefront calls this once and falls back to its built-in image for any
// slot that is missing, so an empty result never leaves a section blank.
const listSectionImages = async (_req, res) => {
  try {
    const docs = await SectionImageModel.find({}, { slot: 1, url: 1, _id: 0 }).lean();
    res.set('Cache-Control', 'public, max-age=60');
    res.json({ success: true, images: toMap(docs) });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message, images: {} });
  }
};

// GET /api/section-images/admin  (admin) -> sections with current images + library
const getSectionImagesAdmin = async (_req, res) => {
  try {
    const [docs, library] = await Promise.all([
      SectionImageModel.find({}, { slot: 1, url: 1, _id: 0 }).lean(),
      buildLibrary(),
    ]);
    const images = toMap(docs);
    const sections = SECTIONS.map((s) => ({
      ...s,
      slots: s.slots.map((x) => ({ ...x, url: images[x.id] || '' })),
    }));
    res.json({ success: true, sections, library });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// POST /api/section-images/set  (admin, multipart)
// body: slot + either a file field "image" (new upload) or "url" (pick from library)
const setSectionImage = async (req, res) => {
  try {
    const slot = String(req.body.slot || '');
    if (!SLOT_IDS.has(slot)) {
      return res.status(400).json({ success: false, message: 'Unknown image slot' });
    }

    let url = '';
    if (req.file) {
      url = await uploadFile(req.file.buffer, req.file.originalname, req.file.mimetype, 'sections');
      const name = String(req.file.originalname || '').replace(/\.[^.]+$/, '').slice(0, 60);
      await SectionMediaModel.updateOne({ url }, { $setOnInsert: { url, name } }, { upsert: true });
    } else {
      url = String(req.body.url || '').trim();
      // Only accept an image that is already in the library, never an arbitrary URL.
      const library = await buildLibrary();
      if (!url || !library.some((l) => l.url === url)) {
        return res.status(400).json({ success: false, message: 'Choose a photo from the library or upload one' });
      }
    }

    await SectionImageModel.updateOne({ slot }, { $set: { slot, url } }, { upsert: true });
    res.json({ success: true, message: 'Image saved', slot, url });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// DELETE /api/section-images/slot/:slot  (admin) -> back to the built-in default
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
