'use strict';
/**
 * Sends notification emails with whichever provider is configured:
 * Brevo first (BREVO_API_KEY + BREVO_SENDER_EMAIL), otherwise Gmail.
 * Returns 'sent' | 'skipped' | 'failed'. Never throws.
 */
const { env } = require('../config/env');
const { sendAuthEmail } = require('./brevo');
const gmail = require('./gmail');

const NOTIFY_FOOTER = 'You received this because you have an account on GoodNeighbor. You can turn off email notifications in your profile.';

function emailEnabled() {
  return env.brevo.enabled || env.gmail.enabled;
}

/** @param {{to, subject, title, message, link, ...layout}} o  layout = renderEmail fields (eyebrow, accent, details, cta, note) */
async function sendNotificationEmail({ to, subject, title, message, ...layout }) {
  const content = {
    eyebrow: 'Notification',
    cta: 'View on GoodNeighbor',
    footer: NOTIFY_FOOTER,
    title: title || subject,
    intro: message,
    ...layout,
  };
  if (env.brevo.enabled) {
    try {
      await sendAuthEmail({ to, subject, ...content });
      return 'sent';
    } catch (err) {
      console.error(`[mailer] Brevo delivery failed: ${err.message}`);
      return 'failed';
    }
  }
  return gmail.sendEmail({ to, subject, content });
}

module.exports = { sendNotificationEmail, emailEnabled };
