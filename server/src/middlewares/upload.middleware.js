// Resume upload: memory storage, one PDF up to 5 MB. Both the declared type and the
// file's magic bytes ("%PDF-") are checked, so a renamed file is rejected.
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES, files: 1, fields: 0, parts: 1 },
  fileFilter(_req, file, cb) {
    const ok = file.mimetype === 'application/pdf' && /\.pdf$/i.test(file.originalname ?? '');
    if (!ok) return cb(ApiError.badRequest('Only PDF files are allowed', 'INVALID_FILE_TYPE'));
    cb(null, true);
  },
});

function requirePdfFile(req, _res, next) {
  if (!req.file) return next(ApiError.badRequest('Please choose a PDF file to upload', 'FILE_REQUIRED'));
  if (req.file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    return next(ApiError.badRequest('This file is not a valid PDF', 'INVALID_FILE_TYPE'));
  }
  next();
}

export const uploadResumeFile = [upload.single('resume'), requirePdfFile];
