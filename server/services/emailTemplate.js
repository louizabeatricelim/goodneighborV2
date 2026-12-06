'use strict';
/**
 * Shared email layout, styled after the app's design system (public/css/styles.css):
 * teal brand, soft surfaces, pill buttons, Instrument Serif italic accents.
 * Email-safe: tables for layout, inline styles only, no SVG, no external CSS.
 */
const { env } = require('../config/env');

const C = {
  primary: '#0a7c8c',
  primary700: '#064f59',
  primary50: '#ebf6f7',
  primary100: '#d2ecef',
  ink: '#0e2a33',
  bg: '#f6f9fa',
  border: '#e4ebed',
  text: '#16282f',
  text2: '#5d6e75',
  muted: '#93a3a9',
};
const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const SERIF = "'Instrument Serif','New York',Georgia,'Times New Roman',serif";
const MONO = "'SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Escaped text with line breaks kept (white-space:pre-line is unreliable in Outlook). */
function para(s) {
  return esc(s).replace(/\r?\n/g, '<br>');
}

/**
 * @param {object} o
 * @param {string} o.title       Heading, e.g. "Verify your"
 * @param {string} [o.accent]    Word(s) shown after the title in teal serif italic, e.g. "email"
 * @param {string} [o.eyebrow]   Small pill above the heading
 * @param {string} [o.intro]     Paragraph under the heading
 * @param {string} [o.code]      Highlighted value (verification code, temporary password)
 * @param {string} [o.codeLabel] Label above the highlighted value
 * @param {Array<{label:string,value:string}>} [o.details] Key facts shown as rows (When, Where, ...)
 * @param {string} [o.note]      Small text under the highlight / button
 * @param {string} [o.cta]       Button label
 * @param {string} [o.link]      App path the button opens, e.g. "/login.html"
 * @param {string} [o.preheader] Inbox preview text
 * @param {string} [o.footer]    Extra footer line
 * @returns {{html:string, text:string}}
 */
function renderEmail(o) {
  const url = o.link ? `${env.appUrl}${o.link}` : env.appUrl;
  const cta = o.cta || 'Open GoodNeighbor';
  const heading = `${o.title}${o.accent ? ` ${o.accent}` : ''}`;
  const details = (o.details || []).filter((d) => d && d.value);
  const footer = o.footer || 'You received this email because of activity on your GoodNeighbor account.';

  const text = [
    heading,
    o.intro,
    o.code ? `${o.codeLabel ? `${o.codeLabel}: ` : ''}${o.code}` : null,
    details.length ? details.map((d) => `${d.label}: ${d.value}`).join('\n') : null,
    o.note,
    `${cta}: ${url}`,
    '— GoodNeighbor',
    footer,
  ].filter(Boolean).join('\n\n');

  const eyebrow = o.eyebrow
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px"><tr>
        <td style="background:${C.primary50};border:1px solid ${C.primary100};border-radius:999px;padding:5px 14px;font-family:${FONT};font-size:12px;font-weight:600;color:${C.primary700};letter-spacing:0.02em">
          <span style="color:${C.primary}">&#9679;</span>&nbsp; ${esc(o.eyebrow)}
        </td></tr></table>`
    : '';

  const accent = o.accent
    ? ` <span style="font-family:${SERIF};font-style:italic;font-weight:400;color:${C.primary};letter-spacing:-0.01em">${esc(o.accent)}</span>`
    : '';

  const codeBlock = o.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr>
        <td align="center" style="background:${C.primary50};border:1px solid ${C.primary100};border-radius:16px;padding:22px 16px">
          ${o.codeLabel ? `<div style="font-family:${FONT};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${C.primary700};margin:0 0 8px">${esc(o.codeLabel)}</div>` : ''}
          <div style="font-family:${MONO};font-size:30px;line-height:1.2;font-weight:700;letter-spacing:0.2em;color:${C.ink}">${esc(o.code)}</div>
        </td></tr></table>`
    : '';

  const detailsBlock = details.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border:1px solid ${C.border};border-radius:16px;border-collapse:separate">
        ${details.map((d, i) => `<tr>
          <td valign="top" width="96" style="width:96px;padding:12px 0 12px 18px;${i ? `border-top:1px solid ${C.border};` : ''}font-family:${FONT};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${C.primary700}">${esc(d.label)}</td>
          <td valign="top" style="padding:11px 18px 11px 8px;${i ? `border-top:1px solid ${C.border};` : ''}font-family:${FONT};font-size:14px;line-height:1.5;font-weight:600;color:${C.ink}">${para(d.value)}</td>
        </tr>`).join('')}
      </table>`
    : '';

  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&amp;family=Instrument+Serif:ital@1&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.bg};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg}">${esc(o.preheader || o.intro || heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}">
<tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">

    <tr><td style="padding:0 4px 20px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="32" height="32" align="center" valign="middle" style="width:32px;height:32px;background:${C.primary};border-radius:9px;font-family:${FONT};font-size:20px;font-weight:700;line-height:32px;color:#ffffff">+</td>
        <td style="padding-left:10px;font-family:${FONT};font-size:17px;font-weight:700;letter-spacing:-0.02em;color:${C.ink}">GoodNeighbor</td>
      </tr></table>
    </td></tr>

    <tr><td style="background:#ffffff;border:1px solid ${C.border};border-radius:24px;padding:36px 36px 32px;box-shadow:0 2px 6px rgba(14,42,51,0.05),0 18px 40px rgba(14,42,51,0.08)">
      ${eyebrow}
      <h1 style="margin:0 0 12px;font-family:${FONT};font-size:26px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:${C.ink}">${esc(o.title)}${accent}</h1>
      ${o.intro ? `<p style="margin:0 0 24px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.text2}">${para(o.intro)}</p>` : ''}
      ${codeBlock}
      ${detailsBlock}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px"><tr>
        <td style="background:${C.primary};border-radius:999px">
          <a href="${esc(url)}" style="display:inline-block;padding:12px 26px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${esc(cta)} &rarr;</a>
        </td></tr></table>
      ${o.note ? `<p style="margin:24px 0 0;padding-top:20px;border-top:1px solid ${C.border};font-family:${FONT};font-size:13px;line-height:1.6;color:${C.text2}">${para(o.note)}</p>` : ''}
    </td></tr>

    <tr><td align="center" style="padding:24px 16px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted}">
      ${para(footer)}<br>
      <a href="${esc(env.appUrl)}" style="color:${C.primary};text-decoration:none;font-weight:600">GoodNeighbor</a> &middot; Healthcare volunteering in Northern Mindanao
    </td></tr>

  </table>
</td></tr>
</table>
</body></html>`;

  return { html, text };
}

module.exports = { renderEmail };
