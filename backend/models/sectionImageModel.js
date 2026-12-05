import mongoose from 'mongoose';

// One document per storefront image slot the admin has customised.
// A slot with no document shows the storefront's built-in default image.
const sectionImageSchema = new mongoose.Schema(
  {
    slot: { type: String, required: true, unique: true, index: true },
    url: { type: String, required: true },
  },
  { timestamps: true }
);

// Photos uploaded from the Section Images page. Kept as a small library so the
// same photo can be reused in several slots without uploading it again.
const sectionMediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
  },
  { timestamps: true }
);

export const SectionImageModel =
  mongoose.models.sectionImage || mongoose.model('sectionImage', sectionImageSchema);

export const SectionMediaModel =
  mongoose.models.sectionMedia || mongoose.model('sectionMedia', sectionMediaSchema);
