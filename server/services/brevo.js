'use strict';
/**
 * Brevo transactional email (https://developers.brevo.com/reference/sendtransacemail).
 * Used for signup verification and forgot-password only. Throws if delivery fails.
 */
const { env } = require('../config/env');
const { renderEmail } = require('./emailTemplate');

const SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10000;

/**
 * @param {object} o  { to, subject } plus the layout fields of renderEmail (title, accent, intro, code, ...)
 */
async function sendAuthEmail({ to, subject, ...content }) {
  if (!env.brevo.enabled) {
    const err = new Error('Brevo is not configured');
    err.code = 'BREVO_DISABLED';
    throw err;
  }
  const { text, html } = renderEmail({ title: subject, ...content });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(SEND_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.brevo.apiKey,
      },
      body: JSON.stringify({
        sender: { name: env.brevo.senderName, email: env.brevo.sender },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
  } catch (err) {
    const wrapped = new Error(err.name === 'AbortError' ? 'Brevo send timed out' : 'Brevo send failed');
    wrapped.code = 'BREVO_FAILED';
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const wrapped = new Error(`Brevo send failed (HTTP ${res.status})`);
    wrapped.code = 'BREVO_FAILED';
    throw wrapped;
  }
}

module.exports = { sendAuthEmail };
