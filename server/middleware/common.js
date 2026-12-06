'use strict';
const rateLimit = require('express-rate-limit');
const { isDbReady } = require('../config/db');

const fail = (res, status, message, details) =>
  res.status(status).json({ success: false, error: details ? { message, details } : { message } });

/**
 * Remove keys that start with "$" or contain "." from body/query/params.
 * Stops MongoDB operator injection like { "email": { "$ne": null } }.
 */
function clean(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) delete obj[key];
    else clean(obj[key]);
  }
}
function sanitizeInput(req, res, next) {
  clean(req.body);
  clean(req.query);
  clean(req.params);
  next();
}

/** 503 instead of hanging when the database is down */
function requireDb(req, res, next) {
  if (!isDbReady()) return fail(res, 503, 'The database is not available right now. Please try again in a moment.');
  next();
}

// ---------- Rate limits (per IP) ----------
const limiter = (windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: { message } },
  });

const apiLimiter = limiter(15, 1000, 'Too many requests. Please slow down and try again in a few minutes.');
const authLimiter = limiter(15, 30, 'Too many login attempts. Please wait 15 minutes and try again.');
const emailLimiter = limiter(15, 8, 'Too many email requests. Please wait 15 minutes and try again.');
const writeLimiter = limiter(15, 300, 'You are doing that too often. Please wait a few minutes.');
const uploadLimiter = limiter(15, 40, 'Too many uploads. Please wait a few minutes.');

/** Unknown /api/... route */
function notFoundApi(req, res) {
  fail(res, 404, `API route not found: ${req.method} ${req.originalUrl}`);
}

/** Turns every error into { success: false, error: { message, details } } */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Our own errors (ApiError.badRequest(...) etc.)
  if (err.expose && err.status) return fail(res, err.status, err.message, err.details);

  // Broken JSON body
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON in request body');
  if (err.type === 'entity.too.large') return fail(res, 413, 'Request is too large');

  // File upload errors (multer)
  if (err.name === 'MulterError') {
    const messages = {
      LIMIT_FILE_SIZE: 'File is too large',
      LIMIT_FILE_COUNT: 'Too many files',
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field',
    };
    return fail(res, 400, messages[err.code] || 'File upload failed');
  }

  // Database errors
  if (err.name === 'CastError') return fail(res, 400, `Invalid ${err.path}`);
  if (err.name === 'ValidationError') {
    const details = Object.fromEntries(Object.entries(err.errors).map(([k, e]) => [k, e.message]));
    return fail(res, 400, Object.values(details)[0] || 'Invalid data', details);
  }
  if (err.code === 11000) return fail(res, 409, 'This already exists');

  console.error('[error]', req.method, req.originalUrl, err);
  fail(res, 500, 'Something went wrong on our side. Please try again.');
}

module.exports = { sanitizeInput, requireDb, apiLimiter, authLimiter, emailLimiter, writeLimiter, uploadLimiter, notFoundApi, errorHandler };
