import multer from "multer";

// Use memory storage so file buffers are available for direct upload to MinIO.
// Files land on req.file.buffer / req.files[field][0].buffer.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per file
  },
  fileFilter: (_req, file, callback) => {
    // Raster images only. SVG can carry JavaScript, so it is rejected.
    const ok = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"].includes(file.mimetype);
    if (ok) {
      callback(null, true);
    } else {
      callback(new Error("Only image files are allowed"), false);
    }
  },
});

export default upload;