'use strict';
const { env, assertRequired } = require('./config/env');

assertRequired();

const app = require('./app');
const { connectDB } = require('./config/db');
const { ensureAdmin } = require('./utils/ensure-admin');
const { startReminderLoop } = require('./services/reminders');

async function start() {
  // Start HTTP first so the static site and /api/health respond even while the DB reconnects.
  const server = app.listen(env.port, () => {
    console.log(`[server] GoodNeighbor running at http://localhost:${env.port}`);
    console.log(`[server] Email links use ${env.appUrl}`);
    if (env.isProd && env.appUrl.includes('localhost')) console.warn('[server] APP_URL is not set: email links will point to localhost. Set APP_URL to the site address.');
    console.log(`[server] Email: ${env.brevo.enabled ? 'Brevo' : env.gmail.enabled ? 'Gmail' : 'disabled (set BREVO_API_KEY + BREVO_SENDER_EMAIL)'}`);
  });

  const tryConnect = async (attempt = 1) => {
    try {
      await connectDB();
    } catch (err) {
      const wait = Math.min(30, attempt * 5);
      console.error(`[db] Could not connect (attempt ${attempt}): ${err.message}. Retrying in ${wait}s…`);
      setTimeout(() => tryConnect(attempt + 1), wait * 1000);
      return;
    }
    try {
      await ensureAdmin();
    } catch (err) {
      console.error(`[admin] Could not set up administrator: ${err.message}`);
    }
  };
  tryConnect();
  startReminderLoop();

  const shutdown = (sig) => {
    console.log(`[server] ${sig} received, shutting down`);
    server.close(() => {
      require('mongoose').connection.close(false).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('[server] Unhandled rejection:', reason instanceof Error ? reason.message : reason);
  });
}

start();
