'use strict';
/**
 * Brevo transactional email (https://developers.brevo.com/reference/sendtransacemail).
 * Used for signup verification and forgot-password only. Throws if delivery fails.
 */
const { env } = require('../config/env');

const SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10000;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderEmail({ title, message, link }) {
  const url = link ? `${env.appUrl}${link}` : env.appUrl;
  const text = `${title}\n\n${message}\n\nOpen GoodNeighbor: ${url}\n\n— GoodNeighbor`;
  const html = `<!doctype html><html><body style="margin:0;background:#f8f8f8;font-family:Segoe UI,Arial,sans-serif;color:#252525">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0"><tr><td align="center">
  <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #eee">
    <tr><td style="background:#D62828;color:#fff;padding:18px 24px;font-size:18px;font-weight:700">GoodNeighbor</td></tr>
    <tr><td style="padding:24px">
      <h2 style="margin:0 0 12px;font-size:20px">${escapeHtml(title)}</h2>
      <p style="margin:0 0 20px;line-height:1.6;white-space:pre-line">${escapeHtml(message)}</p>
      <a href="${escapeHtml(url)}" style="display:inline-block;background:#D62828;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Open GoodNeighbor</a>
    </td></tr>
  </table></td></tr></table></body></html>`;
  return { text, html };
}

async function sendAuthEmail({ to, subject, title, message, link }) {
  if (!env.brevo.enabled) {
    const err = new Error('Brevo is not configured');
    err.code = 'BREVO_DISABLED';
    throw err;
  }
  const { text, html } = renderEmail({ title: title || subject, message, link });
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
