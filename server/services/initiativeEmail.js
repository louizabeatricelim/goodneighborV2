'use strict';
/** Initiative facts (When / Where / Fee) for notification emails. Times are shown in Asia/Manila like the UI. */

const fmt = (d, opts) => new Date(d).toLocaleString('en-PH', { timeZone: 'Asia/Manila', ...opts });

function when(initiative) {
  const { startAt, endAt } = initiative;
  if (!startAt) return '';
  const start = fmt(startAt, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  if (!endAt) return start;
  const sameDay = fmt(startAt, { dateStyle: 'short' }) === fmt(endAt, { dateStyle: 'short' });
  const end = sameDay
    ? fmt(endAt, { hour: 'numeric', minute: '2-digit' })
    : fmt(endAt, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `${start} – ${end}`;
}

function where(initiative) {
  const l = initiative.location || {};
  const line2 = [l.address, l.city, l.province].filter(Boolean).join(', ');
  return [l.name, line2].filter(Boolean).join('\n');
}

function initiativeDetails(initiative, { includeFee = false } = {}) {
  const rows = [
    { label: 'What', value: initiative.title },
    { label: 'When', value: when(initiative) },
    { label: 'Where', value: where(initiative) },
  ];
  if (includeFee && initiative.payment?.isPaid && initiative.payment.fee) {
    rows.push({ label: 'Fee', value: `₱${initiative.payment.fee}` });
  }
  return rows;
}

module.exports = { initiativeDetails, when };
