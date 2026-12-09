import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { AppError } from '../utils/apiResponse.js';

const PUBLIC_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads/public');
const PRIVATE_VAULT_DIR = path.resolve(process.cwd(), 'uploads/private_vault');

for (const dir of [PUBLIC_UPLOADS_DIR, PRIVATE_VAULT_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const DOC_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];

export const uploadPublicImage = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PUBLIC_UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!IMAGE_MIME_TYPES.includes(file.mimetype)) {
      return cb(new AppError(400, 'Only JPG, JPEG, and PNG images are allowed.'));
    }
    cb(null, true);
  },
});

// Memory storage so identity documents & sensitive proofs are encrypted with AES-256-GCM before disk write
export const uploadPrivateDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!DOC_MIME_TYPES.includes(file.mimetype)) {
      return cb(new AppError(400, 'Only JPG, JPEG, PNG, and PDF files are allowed.'));
    }
    cb(null, true);
  },
});

export { PUBLIC_UPLOADS_DIR, PRIVATE_VAULT_DIR };
