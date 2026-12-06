'use strict';
/**
 * Endpoints for an outside scheduler (e.g. cron-job.org). Protected by CRON_SECRET:
 * pass it as ?key=... or the X-Cron-Key header. Disabled when CRON_SECRET is not set.
 */
const crypto = require('crypto');
const router = require('express').Router();
const { env } = require('../config/env');
const { asyncHandler, ok, ApiError } = require('../utils/http');
const { sendDayBeforeReminders } = require('../services/reminders');

function assertKey(req) {
  if (!env.cronSecret) throw ApiError.notFound('Not found');
  const given = Buffer.from(String(req.get('x-cron-key') || req.query.key || ''));
  const expected = Buffer.from(env.cronSecret);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw ApiError.forbidden('Invalid key');
}

// GET or POST /api/cron/reminders
router.all('/reminders', asyncHandler(async (req, res) => {
  assertKey(req);
  ok(res, await sendDayBeforeReminders());
}));

module.exports = router;
