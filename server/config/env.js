'use strict';
/**
 * Reads settings from server/.env (see .env.example) into one `env` object.
 * Everything else in the app uses `env.something` instead of process.env.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const e = process.env;
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

const port = Number(e.PORT) || 3000;

const env = {
  port,
  isProd: e.NODE_ENV === 'production',
  // Public address used in email links. Render sets RENDER_EXTERNAL_URL automatically;
  // APP_URL overrides it (e.g. a custom domain). localhost is only a local-development fallback.
  appUrl: (e.APP_URL || e.RENDER_EXTERNAL_URL || `http://localhost:${port}`).trim().replace(/\/$/, ''),
  mongoUri: e.MONGODB_URI || '',
  jwtSecret: e.JWT_SECRET || '',
  jwtExpiresIn: e.JWT_EXPIRES_IN || '7d',
  corsOrigins: list(e.CORS_ORIGINS),

  // Optional: email notifications (Gmail API). Off unless all three Gmail values are set.
  gmail: {
    clientId: e.GMAIL_CLIENT_ID || '',
    clientSecret: e.GMAIL_CLIENT_SECRET || '',
    refreshToken: e.GMAIL_REFRESH_TOKEN || '',
    sender: e.GMAIL_SENDER || '',
    senderName: e.GMAIL_SENDER_NAME || 'GoodNeighbor',
    enabled: Boolean(e.GMAIL_CLIENT_ID && e.GMAIL_CLIENT_SECRET && e.GMAIL_REFRESH_TOKEN && e.GMAIL_SENDER),
  },

  // Signup verification and forgot-password emails (Brevo transactional API).
  // Secret for /api/cron/* (outside scheduler that sends day-before reminders)
  cronSecret: e.CRON_SECRET || '',

  brevo: {
    apiKey: e.BREVO_API_KEY || '',
    sender: e.BREVO_SENDER_EMAIL || '',
    senderName: e.BREVO_SENDER_NAME || 'GoodNeighbor',
    enabled: Boolean(e.BREVO_API_KEY && e.BREVO_SENDER_EMAIL),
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
