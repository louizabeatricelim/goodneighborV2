'use strict';
/**
 * File uploads (kept in memory, then saved to MongoDB GridFS by the route).
 * The browser's file type can be faked, so verifyFile() also checks the file's
 * first bytes ("magic numbers") to confirm it really is a JPG / PNG / WEBP / PDF.
 */
const multer = require('multer');
const { ApiError } = require('../utils/http');
const { UPLOAD } = require('../config/constants');

function makeUpload(allowedMimes, maxBytes, maxFiles) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: maxFiles },
    fileFilter(req, file, cb) {
      if (allowedMimes.includes(file.mimetype)) return cb(null, true);
      cb(ApiError.badRequest(`Unsupported file type. Allowed: ${allowedMimes.map((m) => m.split('/')[1].toUpperCase()).join(', ')}`));
    },
  });
}

const imageUpload = makeUpload(UPLOAD.imageMimes, UPLOAD.maxImageBytes, 1);
const docUpload = makeUpload(UPLOAD.docMimes, UPLOAD.maxDocBytes, 3);

/** Detect the real type from the file's first bytes. */
function sniff(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

/** Returns the verified MIME type, or throws 400 if the file isn't what it claims. */
function verifyFile(file, allowedMimes) {
  const real = sniff(file?.buffer);
  if (!real || !allowedMimes.includes(real)) {
    throw ApiError.badRequest('This file is not a valid image or document. Upload a JPG, PNG, WEBP' + (allowedMimes.includes('application/pdf') ? ' or PDF.' : '.'));
  }
  return real;
}

module.exports = { imageUpload, docUpload, verifyFile };
