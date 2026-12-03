'use strict';
/**
 * Reads settings from server/.env (see .env.example) into one `env` object.
 * Everything else in the app uses `env.something` instead of process.env.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const e = process.env;
const bool = (v, fallback = false) => (v === undefined || v === '' ? fallback : ['true', '1', 'yes', 'on'].includes(String(v).toLowerCase()));
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

const port = Number(e.PORT) || 3000;

const env = {
  port,
  isProd: e.NODE_ENV === 'production',
  appUrl: (e.APP_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  mongoUri: e.MONGODB_URI || '',
  jwtSecret: e.JWT_SECRET || '',
  jwtExpiresIn: e.JWT_EXPIRES_IN || '7d',
  corsOrigins: list(e.CORS_ORIGINS),

  // Optional: AI assistant (Google Gemini). Off when GEMINI_API_KEY is empty.
  gemini: {
    apiKey: e.GEMINI_API_KEY || '',
    model: e.GEMINI_MODEL || 'gemini-2.5-flash',
    enabled: Boolean(e.GEMINI_API_KEY),
    receiptAnalysis: Boolean(e.GEMINI_API_KEY) && bool(e.GEMINI_RECEIPT_ANALYSIS, false),
    requestsPerHour: Number(e.GEMINI_REQUESTS_PER_HOUR) || 20,
  },

  // Optional: email notifications (Gmail API). Off unless all three Gmail values are set.
  gmail: {
    clientId: e.GMAIL_CLIENT_ID || '',
    clientSecret: e.GMAIL_CLIENT_SECRET || '',
    refreshToken: e.GMAIL_REFRESH_TOKEN || '',
    sender: e.GMAIL_SENDER || '',
    senderName: e.GMAIL_SENDER_NAME || 'GoodNeighbor',
    enabled: Boolean(e.GMAIL_CLIENT_ID && e.GMAIL_CLIENT_SECRET && e.GMAIL_REFRESH_TOKEN && e.GMAIL_SENDER),
  },
};

/** Stop with a clear message if a required setting is missing. */
function assertRequired() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGODB_URI');
  if (!env.jwtSecret) missing.push('JWT_SECRET');
  if (missing.length) {
    console.error(`✖ Missing in server/.env: ${missing.join(', ')}. Copy server/.env.example to server/.env and fill it in.`);
    process.exit(1);
  }
  if (env.jwtSecret.length < 32) {
    console.warn('⚠ JWT_SECRET is short. Use at least 32 random characters.');
  }
}

module.exports = { env, assertRequired };
