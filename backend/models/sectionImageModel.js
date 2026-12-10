import mongoose from 'mongoose';

// One document per storefront image slot the admin has customised.
// A slot with no document shows the storefront's built-in default image.
// url '' = keep the built-in image but use this document's focus point / alt text.
const sectionImageSchema = new mongoose.Schema(
  {
    slot: { type: String, required: true, unique: true, index: true },
    url: { type: String, default: '' },
    // Focus point in percent; the storefront applies `object-position: x% y%`.
    x: { type: Number, min: 0, max: 100, default: 50 },
    y: { type: Number, min: 0, max: 100, default: 50 },
    // '' = use the slot's default alt text from config/sectionSlots.js
    alt: { type: String, maxlength: 160, default: '', trim: true },
  },
  { timestamps: true }
);

// Photos uploaded from the Section Images page. Kept as a small library so the
// same photo can be reused in several slots without uploading it again.
const sectionMediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
    // Pixel size of the stored file (when known) so the admin can warn about low resolution.
    w: { type: Number, min: 0 },
    h: { type: Number, min: 0 },
  },
  { timestamps: true }
);

export const SectionImageModel =
  mongoose.models.sectionImage || mongoose.model('sectionImage', sectionImageSchema);

export const SectionMediaModel =
  mongoose.models.sectionMedia || mongoose.model('sectionMedia', sectionMediaSchema);
