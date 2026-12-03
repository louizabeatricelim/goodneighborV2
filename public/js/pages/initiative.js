// Initiative details (initiative.html?id=...): info, join / cancel, payment proof, announcements, group chat
import { api } from '/js/api.js';
import {
  initPage, getMeta, esc, icon, avatar, verifiedTick, loading, emptyState, notice, toast, withLoading,
  fmtRange, fmtDateTime, timeAgo, peso, statusBadge, regBadge, payBadge, param, $,
} from '/js/ui.js';
import { cover, placeText, openModal } from '/js/cards.js';

const user = await initPage({ active: 'explore' });
const meta = await getMeta();
const id = param('id');
const root = $('#root');
let item = null;

const list = (arr) => (arr?.length ? `<ul class="list">${arr.map((x) => `<li>${icon('check', 16)}<span>${esc(x)}</span></li>`).join('')}</ul>` : '');
const section = (title, body) => (body ? `<section class="mb-3"><h2>${esc(title)}</h2>${body}</section>` : '');

async function load() {
  root.innerHTML = loading();
  if (!id) {
    root.innerHTML = emptyState('Initiative not found', 'The link is missing an initiative ID.', '<a class="btn btn-primary" href="/explore.html">Explore initiatives</a>');
    return;
  }
  try {
    ({ data: item } = await api(`/initiatives/${encodeURIComponent(id)}`));
    document.title = `${item.title} — GoodNeighbor Health`;
    render();
  } catch (err) {
    root.innerHTML = emptyState(err.status === 404 ? 'Initiative not found' : 'Could not load this initiative', err.status === 404 ? 'It may be a draft, or it was removed.' : err.message, '<a class="btn btn-primary" href="/explore.html">Explore initiatives</a>');
  }
}

function render() {
  const v = item.viewer || {};
  const reg = v.myRegistration;
  const isMember = v.isHost || v.isAdmin || ['approved', 'attended', 'absent'].includes(reg?.status);
  const showChat = isMember && item.status !== 'draft';
  const host = item.host || {};
  const org = item.organization;
  const pay = item.payment || {};

  root.innerHTML = `
    <nav class="text-sm mb-2"><a href="/explore.html">← All initiatives</a></nav>
    ${item.status === 'cancelled' ? `<div class="notice notice-error">This initiative was cancelled${item.cancellationReason ? `: ${esc(item.cancellationReason)}` : '.'}</div>` : ''}
    ${item.status === 'draft' ? '<div class="notice notice-warn">This is a draft. Only you and admins can see it until it is published.</div>' : ''}
    ${cover(item, { extraClass: 'detail-cover' })}
    <div class="layout-sidebar">
      <div>
        <div class="row mb-2"><span class="i-cat">${esc(meta.categories[item.category] || 'Health initiative')}</span>${statusBadge(item.displayStatus)}</div>
        <h1>${esc(item.title)}</h1>
        <div class="row mb-2">
          ${avatar(host, 'sm')}
          <span>Hosted by <a href="/user.html?id=${esc(host._id)}">${esc(host.fullName || 'a volunteer')}</a> ${verifiedTick(host)}</span>
          ${org ? `<span class="muted">·</span><a href="/organization.html?id=${esc(org._id)}">${esc(org.name)}</a>${org.verificationStatus === 'verified' ? ' <span class="badge badge-green">Verified org</span>' : ''}` : ''}
        </div>

        <div class="detail-meta">
          <div class="meta-box"><small>Date & time</small><strong>${esc(fmtRange(item.startAt, item.endAt))}</strong></div>
          <div class="meta-box"><small>Location</small><strong>${esc(placeText(item.location))}</strong>${item.location?.address ? `<div class="text-sm muted">${esc(item.location.address)}</div>` : ''}</div>
          <div class="meta-box"><small>Registration</small><strong>${item.requiresApproval ? 'Host approves each volunteer' : 'Instant confirmation'}</strong>${item.registrationDeadline ? `<div class="text-sm muted">Closes ${esc(fmtDateTime(item.registrationDeadline))}</div>` : ''}</div>
          <div class="meta-box"><small>Fee</small><strong>${pay.isPaid ? peso(pay.fee) : 'Free'}</strong></div>
        </div>

        ${section('About this initiative', item.description ? `<p class="prose">${esc(item.description)}</p>` : '<p class="muted">No description yet.</p>')}
        ${section('Volunteer requirements', list(item.requirements))}
        ${section('Skills needed', item.requiredSkills?.length ? `<div class="chips">${item.requiredSkills.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div>` : '')}
        ${section('Who can join', item.eligibility ? `<p>${esc(item.eligibility)}</p>` : '')}
        ${section('How to register', item.registrationInstructions ? `<p class="prose">${esc(item.registrationInstructions)}</p>` : '')}
        ${section('What to prepare', list(item.checklist))}
        ${section('Important reminders', list(item.reminders))}
        ${item.coordinates ? section('Where', `<div id="detail-map" class="map"></div>`) : ''}
        ${section('Contact', contactHTML(item.contact))}
        ${item.announcements?.length ? section('Announcements', item.announcements.slice().reverse().map((a) => `<div class="card mb-2"><div class="card-body"><strong>${esc(a.title)}</strong><div class="text-xs muted mb-2">${esc(timeAgo(a.createdAt))}</div><p class="prose mb-0">${esc(a.message)}</p></div></div>`).join('')) : ''}
        ${showChat ? section('Group chat', `<div class="card chat-box" id="chat"><div class="chat-messages" id="chat-messages">${loading()}</div><form class="chat-form" id="chat-form"><input class="input" name="text" maxlength="1000" placeholder="Write a message…" autocomplete="off" aria-label="Message"><button class="btn btn-teal" type="submit">Send</button></form></div>`) : ''}
      </div>

      <aside class="stack sticky">
        <div class="card"><div class="card-body stack">
          ${slotsHTML()}
          <div id="action-notice"></div>
          <div id="actions" class="stack-sm">${actionsHTML(v, reg)}</div>
        </div></div>
        ${reg && pay.isPaid && ['pending', 'approved'].includes(reg.status) ? paymentCardHTML(reg, pay) : ''}
      </aside>
    </div>`;

  bindActions(reg);
  if (item.coordinates) drawMap();
  if (showChat) startChat();
}

function contactHTML(c) {
  if (!c || !(c.name || c.phone || c.email)) return '';
  return `<div class="meta-box">${[c.name && esc(c.name), c.phone && esc(c.phone), c.email && `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`].filter(Boolean).join('<br>')}</div>`;
}

function slotsHTML() {
  if (!item.capacity) return '';
  const pct = Math.min(100, Math.round(((item.slotsTaken || 0) / item.capacity) * 100));
  return `<div><div class="row-between text-sm mb-2"><strong>${item.slotsTaken || 0} of ${item.capacity} joined</strong><span class="${item.slotsAvailable <= 3 ? 'bad' : 'ok'}">${item.slotsAvailable} slots left</span></div><div class="progress"><span style="width:${pct}%"></span></div></div>`;
}

/* ---------- The right-side action box ---------- */
function actionsHTML(v, reg) {
  if (v.isHost || v.isAdmin) {
    const problems = Object.values(item.publishProblems || {});
    return `${v.isHost ? '<p class="text-sm muted mb-0">You are the host of this initiative.</p>' : '<p class="text-sm muted mb-0">You are viewing as an administrator.</p>'}
      <a class="btn btn-teal btn-block" href="/manage.html?id=${esc(item._id)}">Manage volunteers</a>
      ${['cancelled', 'completed'].includes(item.displayStatus) ? '' : `<a class="btn btn-secondary btn-block" href="/initiative-form.html?id=${esc(item._id)}">Edit details</a>`}
      ${problems.length ? `<div class="notice notice-warn mb-0">Before publishing:<ul class="list mt-2">${problems.map((p) => `<li>• ${esc(p)}</li>`).join('')}</ul></div>` : ''}`;
  }
  if (!user) {
    return `<a class="btn btn-primary btn-block btn-lg" href="/login.html?next=${encodeURIComponent(location.pathname + location.search)}">Log in to join</a>
      <p class="text-sm muted text-center mb-0">New here? <a href="/register.html?next=${encodeURIComponent(location.pathname + location.search)}">Create an account</a></p>`;
  }
  if (user.role === 'admin') return '<p class="text-sm muted mb-0">Administrator accounts cannot register as volunteers.</p>';

  const active = reg && ['pending', 'approved', 'attended', 'absent'].includes(reg.status);
  if (active) {
    const started = new Date(item.startAt) <= new Date();
    const msg = {
      pending: 'Your application was sent. The host will review it soon.',
      approved: "You're in! See you there.",
      attended: 'Thank you for volunteering! Your attendance was recorded.',
      absent: 'You were marked absent for this initiative.',
    }[reg.status];
    return `<div class="row">${regBadge(reg.status)}${item.payment?.isPaid ? payBadge(reg.paymentStatus) : ''}</div>
      <p class="mb-0">${msg}</p>
      ${['pending', 'approved'].includes(reg.status) && !started && item.status === 'published' ? '<button class="btn btn-danger btn-block" id="cancel-btn">Cancel my registration</button>' : ''}`;
  }

  // Not registered (or previously cancelled/declined)
  const before = reg ? `<p class="text-sm muted mb-0">Your last registration was ${esc(reg.status)}${reg.declineReason ? `: ${esc(reg.declineReason)}` : ''}.</p>` : '';
  const why = {
    full: 'This initiative is full.',
    closed: 'Registration has closed.',
    ongoing: 'This initiative has already started.',
    completed: 'This initiative has ended.',
    cancelled: 'This initiative was cancelled.',
    draft: 'This initiative is not published yet.',
  }[item.displayStatus];
  if (why) return `${before}<p class="mb-0"><strong>${why}</strong></p><a class="btn btn-secondary btn-block" href="/explore.html">Find other initiatives</a>`;
  return `${before}<button class="btn btn-primary btn-block btn-lg" id="join-btn">${reg ? 'Register again' : 'Join this initiative'}</button>
    ${item.payment?.isPaid ? `<p class="text-sm muted mb-0">Registration fee: <strong>${peso(item.payment.fee)}</strong>. You'll submit proof of payment after joining.</p>` : ''}`;
}

function bindActions(reg) {
  $('#join-btn')?.addEventListener('click', () =>
    openModal({
      title: 'Join this initiative',
      intro: `<strong>${esc(item.title)}</strong><br>${esc(fmtRange(item.startAt, item.endAt))} · ${esc(placeText(item.location))}`,
      fields: '<div class="field"><label for="m-note">Message to the host (optional)</label><textarea class="textarea" id="m-note" name="note" maxlength="500" rows="3" placeholder="e.g. I\'m a 3rd-year nursing student and can help with BP checks."></textarea></div>',
      submitLabel: 'Confirm · Join',
      onSubmit: (vals) => api('/registrations', { method: 'POST', body: { initiativeId: item._id, note: vals.note } }),
    }).then((done) => {
      if (!done) return;
      toast(item.requiresApproval ? 'Application sent! The host will review it.' : "You're registered!");
      load();
    })
  );

  $('#cancel-btn')?.addEventListener('click', () =>
    openModal({
      title: 'Cancel your registration?',
      intro: 'Your slot will be given to someone else. You can register again later while slots are open.',
      fields: '<div class="field"><label for="m-reason">Reason (optional, shared with the host)</label><textarea class="textarea" id="m-reason" name="reason" maxlength="500" rows="3"></textarea></div>',
      submitLabel: 'Cancel registration',
      danger: true,
      onSubmit: (vals) => api(`/registrations/${reg._id}/cancel`, { method: 'POST', body: { reason: vals.reason } }),
    }).then((done) => {
      if (!done) return;
      toast('Registration cancelled');
      load();
    })
  );

  $('#pay-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    fd.append('registrationId', reg._id);
    if (!fd.get('receipt')?.size) return notice('#pay-notice', 'Attach a screenshot or photo of your receipt.');
    withLoading(form.querySelector('[type=submit]'), async () => {
      try {
        await api('/payments', { method: 'POST', form: fd });
        toast('Payment proof sent! The host will verify it.');
        load();
      } catch (err) {
        notice('#pay-notice', err.message);
      }
    });
  });
}

/* ---------- Paying the fee (paid initiatives) ---------- */
function paymentCardHTML(reg, pay) {
  const last = reg.latestPayment;
  const ways = [
    pay.gcashNumber ? `<div><strong>GCash:</strong> ${esc(pay.gcashNumber)}${pay.gcashName ? ` (${esc(pay.gcashName)})` : ''}</div>` : '',
    pay.qrImage ? `<img src="/api/files/public/${esc(pay.qrImage)}" alt="Payment QR code" style="max-width:220px;border-radius:10px;margin:6px auto">` : '',
    pay.bankInstructions ? `<div class="prose"><strong>Online banking:</strong> ${esc(pay.bankInstructions)}</div>` : '',
    pay.instructions ? `<div class="prose">${esc(pay.instructions)}</div>` : '',
  ].join('');

  let body;
  if (reg.paymentStatus === 'confirmed') body = '<div class="notice notice-success mb-0">Your payment was confirmed by the host. You\'re all set!</div>';
  else if (reg.paymentStatus === 'pending') body = `<div class="notice notice-info mb-0">Your payment proof${last ? ` (ref. ${esc(last.referenceNumber)})` : ''} is waiting for the host to verify it.</div>`;
  else {
    const providers = Object.entries(meta.paymentProviders).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('');
    body = `${reg.paymentStatus === 'rejected' && last ? `<div class="notice notice-error">Your last payment was not accepted${last.rejectionReason ? `: ${esc(last.rejectionReason)}` : ''}. Please submit a new one.</div>` : ''}
      <div class="stack-sm text-sm">${ways || '<span class="muted">Contact the host for payment details.</span>'}</div>
      <form id="pay-form" class="stack-sm" novalidate>
        <div class="field"><label for="p-provider">Paid with</label><select class="select" id="p-provider" name="provider">${providers}</select></div>
        <div class="field"><label for="p-ref">Reference number</label><input class="input" id="p-ref" name="referenceNumber" maxlength="64" required placeholder="From your receipt"></div>
        <div class="field"><label for="p-amount">Amount paid</label><div class="input-prefix"><span>₱</span><input class="input" id="p-amount" name="amount" type="number" min="1" step="0.01" value="${esc(pay.fee)}" required></div></div>
        <div class="field"><label for="p-date">Date paid</label><input class="input" id="p-date" name="paidAt" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
        <div class="field"><label for="p-receipt">Receipt screenshot</label><input class="input" id="p-receipt" name="receipt" type="file" accept="image/jpeg,image/png,image/webp" required></div>
        <div id="pay-notice"></div>
        <button class="btn btn-primary btn-block" type="submit">Submit payment proof</button>
      </form>`;
  }
  return `<div class="card"><div class="card-header"><h3>${icon('peso', 18)} Registration fee · ${peso(pay.fee)}</h3></div><div class="card-body stack">${body}</div></div>`;
}

/* ---------- Small map ---------- */
function drawMap() {
  if (!window.L) {
    $('#detail-map').outerHTML = `<p class="muted">${esc(item.location?.address || '')}</p>`;
    return;
  }
  const { lat, lng } = item.coordinates;
  const m = L.map('detail-map', { scrollWheelZoom: false }).setView([lat, lng], 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
  L.circleMarker([lat, lng], { radius: 10, color: '#fff', weight: 2, fillColor: '#1f8a78', fillOpacity: 1 }).addTo(m).bindPopup(esc(placeText(item.location)));
}

/* ---------- Group chat (checks for new messages every 5 seconds) ---------- */
let chatTimer = null;
function startChat() {
  clearInterval(chatTimer);
  const box = $('#chat-messages');
  const form = $('#chat-form');
  let lastId = null;
  let since = new Date().toISOString();
  let first = true;

  const bubble = (m) => `<div class="msg ${m.mine ? 'mine' : ''}" data-id="${esc(m._id)}">
      <small>${m.mine ? 'You' : `${esc(m.author.fullName)}${m.author.role ? ` · ${esc(m.author.role === 'host' ? 'Host' : 'Moderator')}` : ''}`} · ${esc(timeAgo(m.createdAt))}</small>
      <div class="msg-bubble">${m.deleted ? '<em class="muted">Message deleted</em>' : esc(m.text)}</div></div>`;

  async function poll() {
    try {
      const { data } = await api(`/chat/${item._id}`, { query: lastId ? { after: lastId, since } : {} });
      since = data.serverTime;
      if (first) {
        box.innerHTML = data.messages.length ? '' : '<p class="muted text-center text-sm" id="chat-empty">No messages yet. Say hi to your fellow volunteers!</p>';
        first = false;
      }
      if (data.messages.length) {
        $('#chat-empty')?.remove();
        const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        box.insertAdjacentHTML('beforeend', data.messages.map(bubble).join(''));
        lastId = data.messages[data.messages.length - 1]._id;
        if (nearBottom || data.messages.some((m) => m.mine)) box.scrollTop = box.scrollHeight;
      }
      for (const rid of data.removed || []) {
        const el = box.querySelector(`[data-id="${CSS.escape(rid)}"] .msg-bubble`);
        if (el) el.innerHTML = '<em class="muted">Message deleted</em>';
      }
      if (!data.chat.canPost) {
        form.innerHTML = '<p class="muted text-sm mb-0">This chat is read-only because the initiative was cancelled.</p>';
      }
    } catch (err) {
      if (err.status === 403 || err.status === 404) clearInterval(chatTimer);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.elements.text;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    try {
      await api(`/chat/${item._id}`, { method: 'POST', body: { text } });
      poll();
    } catch (err) {
      input.value = text;
      toast(err.message, 'error');
    }
  });

  poll();
  chatTimer = setInterval(() => {
    if (!document.hidden) poll();
  }, 5000);
}

load();
