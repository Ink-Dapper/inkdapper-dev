import express from 'express';
import adminAuth from '../middleware/adminAuth.js';
import upload from '../middleware/multer.js';
import {
  listSectionImages,
  getSectionImagesAdmin,
  setSectionImage,
  resetSectionImage,
  deleteLibraryImage,
} from '../controllers/sectionImageController.js';

const sectionImageRouter = express.Router();

// Storefront (public, read only)
sectionImageRouter.get('/', listSectionImages);

// Admin
sectionImageRouter.get('/admin', adminAuth, getSectionImagesAdmin);
sectionImageRouter.post('/set', adminAuth, upload.single('image'), setSectionImage);
sectionImageRouter.delete('/slot/:slot', adminAuth, resetSectionImage);
sectionImageRouter.delete('/library/:id', adminAuth, deleteLibraryImage);

export default sectionImageRouter;
