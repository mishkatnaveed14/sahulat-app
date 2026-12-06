import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { isCloudinaryConfigured, uploadBufferToCloudinary } from '../config/cloudinary.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = path.resolve(__dirname, '../uploads');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const ALLOWED_EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

function hasValidMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

const storage = multer.memoryStorage();

export const uploadProviderDocs = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per document
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WebP images and PDF documents are allowed.'));
    }
    cb(null, true);
  },
});

export async function persistUploadedFile(file) {
  if (!hasValidMagicBytes(file.buffer, file.mimetype)) {
    const err = new Error(`Invalid or corrupted file signature for "${file.originalname}".`);
    err.statusCode = 422;
    throw err;
  }

  if (isCloudinaryConfigured()) {
    try {
      const result = await uploadBufferToCloudinary(file.buffer, file.originalname);
      if (result?.secure_url) {
        return {
          name: file.originalname,
          url: result.secure_url,
          mimeType: file.mimetype,
        };
      }
    } catch (cloudErr) {
      console.warn(
        `⚠️  Cloudinary upload failed (${cloudErr?.message || cloudErr}). Falling back to local /uploads storage.`
      );
    }
  } else {
    console.warn(
      '⚠️  WARNING: Cloudinary credentials are not set. Saving uploaded provider document to local /uploads fallback.'
    );
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const ext = ALLOWED_EXT_MAP[file.mimetype] || '.bin';
  const safeBase = crypto.randomUUID();
  const filename = `${safeBase}${ext}`;
  const resolvedPath = path.resolve(UPLOADS_DIR, filename);

  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload destination path.');
  }

  await fs.promises.writeFile(resolvedPath, file.buffer);

  return {
    name: file.originalname,
    url: `/uploads/${filename}`,
    mimeType: file.mimetype,
  };
}
