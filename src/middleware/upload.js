const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');
fs.mkdirSync(env.uploadDir, { recursive: true });

// Extension allow-list in addition to mimetype (mimetype alone is client-spoofable).
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.mp4', '.webm', '.mov']);

const storage = multer.diskStorage({
  destination: env.uploadDir,
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (/^(image|video)\//.test(file.mimetype) && ALLOWED_EXT.has(ext)) cb(null, true);
  else cb(new Error('Only image/video uploads are allowed'));
};
const upload = multer({ storage, fileFilter, limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 4 } });
const toMedia = (files = []) => files.map(f => ({ url: `/uploads/${f.filename}`, type: f.mimetype.startsWith('video') ? 'video' : 'image' }));
module.exports = { upload, toMedia };
