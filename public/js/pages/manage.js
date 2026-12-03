// Manage an initiative (manage.html?id=...): participants, payments, attendance, announcements
import { api, session } from '/js/api.js';
import {
  initPage, esc, icon, avatar, verifiedTick, loading, emptyState, toast, withLoading, notice,
  fmtRange, fmtDate, fmtDateTime, timeAgo, peso, statusBadge, regBadge, payBadge, param, $, $$,
} from '/js/ui.js';
import { openModal } from '/js/cards.js';

await initPage({ active: 'host', requireAuth: true });
const id = param('id');
let info = null; // initiative summary from the participants endpoint
let initiative = null; // full initiative (for announcements, status)
const state = { filter: 'all', tab: 'participants' };

const reasonField = (label, required = false) =>
  `<div class="field"><label for="m-reason">${esc(label)}${required ? ' <span class="req">*</span>' : ''}</label><textarea class="textarea" id="m-reason" name="reason" rows="3" maxlength="500" ${required ? 'required' : ''}></textarea></div>`;

/* ───────── Top summary ───────── */
async function loadSummary() {
  ({ data: initiative } = await api(`/initiatives/${encodeURIComponent(id)}`));
  if (!initiative.viewer?.isHost && !initiative.viewer?.isAdmin) throw Object.assign(new Error('Only the host of this initiative can manage it.'), { status: 403 });
  const i = initiative;
  const canCancel = i.status === 'published' && i.displayStatus !== 'completed';
  $('#summary').innerHTML = `<div class="page-header">
      <div><div class="row mb-2">${statusBadge(i.displayStatus)}${i.payment?.isPaid ? `<span class="badge badge-coral">${peso(i.payment.fee)} fee</span>` : ''}</div>
        <h1>${esc(i.title)}</h1><p>${esc(fmtRange(i.startAt, i.endAt))} · ${i.slotsTaken || 0} of ${i.capacity || 0} slots taken</p></div>
      <div class="row">
        <a class="btn btn-secondary btn-sm" href="/initiative.html?id=${esc(i._id)}">View page</a>
        ${['cancelled', 'completed'].includes(i.displayStatus) ? '' : `<a class="btn btn-secondary btn-sm" href="/initiative-form.html?id=${esc(i._id)}">Edit</a>`}
        ${canCancel ? '<button class="btn btn-danger btn-sm" id="cancel-init">Cancel initiative</button>' : ''}
      </div>
    </div>
    ${i.status === 'cancelled' ? `<div class="notice notice-error">Cancelled${i.cancellationReason ? `: ${esc(i.cancellationReason)}` : ''}. Registration history is kept below.</div>` : ''}
    <div id="page-notice"></div>`;
  $('#tab-payments').hidden = !i.payment?.isPaid;

  $('#cancel-init')?.addEventListener('click', async () => {
    const ok = await openModal({
      title: 'Cancel this initiative?',
      intro: 'Every registered volunteer will be notified. Registrations are kept as history. Volunteers who already paid are told to coordinate refunds with you. <strong>This can\'t be undone.</strong>',
      fields: reasonField('Reason (shown to volunteers)'),
      submitLabel: 'Cancel initiative',
      danger: true,
      onSubmit: (v) => api(`/initiatives/${i._id}/cancel`, { method: 'POST', body: { reason: v.reason } }),
    });
    if (ok) {
      toast('Initiative cancelled. Volunteers were notified.');
      refresh();
    }
  });
}

/* ───────── Participants tab ───────── */
function personCell(r) {
  const u = r.user;
  return `<div class="row" style="flex-wrap:nowrap">${avatar(u, 'sm')}<div style="min-width:0">
    <a href="/user.html?id=${esc(u._id)}"><strong>${esc(u.fullName)}</strong></a> ${verifiedTick(u)}
    <div class="text-xs muted">${esc(u.email || '')}${u.phone ? ` · ${esc(u.phone)}` : ''}</div>
    ${u.verified && u.profession ? `<div class="text-xs muted">${esc(u.profession)}</div>` : ''}</div></div>`;
}

async function loadParticipants() {
  const panel = $('#panel-participants');
  panel.innerHTML = loading();
  const { data } = await api(`/initiatives/${id}/participants`, { query: { status: state.filter, limit: 200 } });
  info = data.initiative;
  const c = data.counts;
  const chip = (key, label) => `<button type="button" class="chip ${state.filter === key ? 'active' : ''}" data-filter="${key}">${label}${key === 'all' ? '' : ` (${c[key] || 0})`}</button>`;

  panel.innerHTML = `<div class="chips mb-3">${chip('all', 'All')}${chip('pending', 'To review')}${chip('approved', 'Approved')}${chip('declined', 'Declined')}${chip('cancelled', 'Cancelled')}</div>
    ${data.items.length ? `<div class="card table-wrap"><table class="table">
      <thead><tr><th>Volunteer</th><th>Message</th><th>Registered</th><th>Status</th><th></th></tr></thead>
      <tbody>${data.items.map((r) => `<tr>
        <td>${personCell(r)}</td>
        <td class="text-sm" style="max-width:240px">${r.note ? esc(r.note) : '<span class="muted">–</span>'}${r.declineReason ? `<div class="text-xs bad">Declined: ${esc(r.declineReason)}</div>` : ''}${r.cancellationReason ? `<div class="text-xs muted">Cancelled: ${esc(r.cancellationReason)}</div>` : ''}</td>
        <td class="text-sm">${esc(fmtDate(r.createdAt))}</td>
        <td><div class="stack-sm" style="align-items:flex-start">${regBadge(r.status)}${info.isPaid ? payBadge(r.paymentStatus) : ''}</div></td>
        <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          ${r.status === 'pending' ? `<button class="btn btn-teal btn-sm" data-approve="${esc(r._id)}">Approve</button>` : ''}
          ${['pending', 'approved'].includes(r.status) && !['cancelled', 'completed'].includes(info.displayStatus) ? `<button class="btn btn-danger btn-sm" data-decline="${esc(r._id)}" data-name="${esc(r.user.fullName)}">${r.status === 'pending' ? 'Decline' : 'Remove'}</button>` : ''}
        </div></td>
      </tr>`).join('')}</tbody></table></div>`
      : `<div class="card">${emptyState(state.filter === 'all' ? 'No volunteers yet' : 'No one here', state.filter === 'all' ? 'Share your initiative page so people can join.' : '', '', 'users')}</div>`}`;

  $$('[data-filter]', panel).forEach((b) => b.addEventListener('click', () => {
    state.filter = b.dataset.filter;
    loadParticipants();
  }));
  $$('[data-approve]', panel).forEach((b) => b.addEventListener('click', () => withLoading(b, async () => {
    try {
      await api(`/registrations/${b.dataset.approve}/approve`, { method: 'POST' });
      toast('Volunteer approved');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  })));
  $$('[data-decline]', panel).forEach((b) => b.addEventListener('click', async () => {
    const ok = await openModal({
      title: `Decline ${b.dataset.name}?`,
      intro: 'Their slot will open up again. They will be notified.',
      fields: reasonField('Reason (optional, shared with the volunteer)'),
      submitLabel: 'Decline',
      danger: true,
      onSubmit: (v) => api(`/registrations/${b.dataset.decline}/decline`, { method: 'POST', body: { reason: v.reason } }),
    });
    if (ok) {
      toast('Volunteer declined');
      refresh();
    }
  }));
}

/* ───────── Payments tab ───────── */
async function openReceipt(paymentId) {
  // The receipt is private, so we fetch it with the login token and open it as a blob
  try {
    const res = await fetch(`/api/payments/${paymentId}/receipt`, { headers: { Authorization: `Bearer ${session.token}` } });
    if (!res.ok) throw new Error('Could not open the receipt');
    const url = URL.createObjectURL(await res.blob());
    await openModal({ title: 'Payment receipt', fields: `<img src="${url}" alt="Receipt" style="max-height:60vh;margin:0 auto;border-radius:10px">`, submitLabel: 'Done' });
    URL.revokeObjectURL(url);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadPayments() {
  const panel = $('#panel-payments');
  panel.innerHTML = loading();
  const { data } = await api(`/payments/initiative/${id}`, { query: { limit: 100 } });
  panel.innerHTML = data.items.length
    ? `<p class="muted text-sm">Check each receipt against your GCash or bank app before confirming. Fee: <strong>${peso(data.fee)}</strong>.</p>
      <div class="card table-wrap"><table class="table">
      <thead><tr><th>Volunteer</th><th>Amount</th><th>Reference</th><th>Submitted</th><th>Status</th><th></th></tr></thead>
      <tbody>${data.items.map((p) => `<tr>
        <td><strong>${esc(p.user?.fullName)}</strong><div class="text-xs muted">${esc(p.user?.email || '')}</div></td>
        <td><strong class="${Number(p.amount) !== Number(data.fee) ? 'bad' : ''}">${peso(p.amount)}</strong><div class="text-xs muted">${esc(p.provider)}</div></td>
        <td class="text-sm">${esc(p.referenceNumber)}${p.aiAnalysis?.flags?.length ? `<div class="text-xs bad">⚠ ${p.aiAnalysis.flags.map(esc).join('<br>⚠ ')}</div>` : ''}</td>
        <td class="text-sm">${esc(timeAgo(p.createdAt))}${p.paidAt ? `<div class="text-xs muted">Paid ${esc(fmtDate(p.paidAt))}</div>` : ''}</td>
        <td>${payBadge(p.status === 'pending' ? 'pending' : p.status)}${p.rejectionReason ? `<div class="text-xs muted">${esc(p.rejectionReason)}</div>` : ''}${p.reviewedBy ? `<div class="text-xs muted">by ${esc(p.reviewedBy.fullName)}</div>` : ''}</td>
        <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          <button class="btn btn-ghost btn-sm" data-receipt="${esc(p._id)}">Receipt</button>
          ${p.status === 'pending' ? `<button class="btn btn-teal btn-sm" data-confirm="${esc(p._id)}">Confirm</button><button class="btn btn-danger btn-sm" data-reject="${esc(p._id)}">Reject</button>` : ''}
        </div></td>
      </tr>`).join('')}</tbody></table></div>`
    : `<div class="card">${emptyState('No payments yet', 'When volunteers submit proof of payment, it shows up here.', '', 'peso')}</div>`;

  $$('[data-receipt]', panel).forEach((b) => b.addEventListener('click', () => openReceipt(b.dataset.receipt)));
  $$('[data-confirm]', panel).forEach((b) => b.addEventListener('click', () => withLoading(b, async () => {
    try {
      await api(`/payments/${b.dataset.confirm}/confirm`, { method: 'POST' });
      toast('Payment confirmed');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  })));
  $$('[data-reject]', panel).forEach((b) => b.addEventListener('click', async () => {
    const ok = await openModal({
      title: 'Reject this payment?',
      intro: 'The volunteer will be asked to submit a new proof of payment.',
      fields: reasonField('Reason', true),
      submitLabel: 'Reject payment',
      danger: true,
      onSubmit: (v) => api(`/payments/${b.dataset.reject}/reject`, { method: 'POST', body: { reason: v.reason } }),
    });
    if (ok) {
      toast('Payment rejected');
      refresh();
    }
  }));
}

/* ───────── Attendance tab ───────── */
async function loadAttendance() {
  const panel = $('#panel-attendance');
  panel.innerHTML = loading();
  const { data } = await api(`/initiatives/${id}/participants`, { query: { status: 'roster', limit: 200 } });
  const started = new Date(info?.startAt || initiative.startAt) <= new Date();
  const canMark = started && initiative.status === 'published';
  const counts = data.counts;
  const why = initiative.status !== 'published' ? 'Attendance can only be recorded for active initiatives.' : 'You can mark attendance once the initiative starts. Until then, use this as your printable roster.';

  panel.innerHTML = `<div class="row-between mb-3">
      <div class="row"><span class="badge badge-blue">${counts.attended || 0} attended</span><span class="badge badge-red">${counts.absent || 0} absent</span><span class="badge badge-gray">${counts.approved || 0} not marked</span></div>
      <button class="btn btn-secondary btn-sm no-print" id="print-btn">Print roster</button>
    </div>
    ${canMark ? '' : `<div class="notice notice-info no-print">${esc(why)}</div>`}
    ${data.items.length ? `<div class="card table-wrap"><table class="table">
      <thead><tr><th>#</th><th>Volunteer</th><th>Status</th><th class="no-print"></th></tr></thead>
      <tbody>${data.items.map((r, n) => `<tr>
        <td class="muted">${n + 1}</td>
        <td>${personCell(r)}</td>
        <td>${regBadge(r.status)}${r.attendance ? `<div class="text-xs muted">${esc(fmtDateTime(r.attendance.markedAt))}</div>` : ''}</td>
        <td class="no-print"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          <button class="btn btn-sm ${r.status === 'attended' ? 'btn-teal' : 'btn-secondary'}" data-mark="attended" data-id="${esc(r._id)}" ${canMark ? '' : 'disabled'}>${icon('check', 14)} Attended</button>
          <button class="btn btn-sm ${r.status === 'absent' ? 'btn-danger' : 'btn-ghost'}" data-mark="absent" data-id="${esc(r._id)}" ${canMark ? '' : 'disabled'}>Absent</button>
        </div></td>
      </tr>`).join('')}</tbody></table></div>`
      : `<div class="card">${emptyState('No approved volunteers yet', 'Approve volunteers in the Participants tab first.', '', 'users')}</div>`}`;

  $('#print-btn').addEventListener('click', () => window.print());
  $$('[data-mark]', panel).forEach((b) => b.addEventListener('click', () => withLoading(b, async () => {
    try {
      await api(`/registrations/${b.dataset.id}/attendance`, { method: 'POST', body: { status: b.dataset.mark } });
      loadAttendance();
    } catch (err) {
      toast(err.message, 'error');
    }
  })));
}

/* ───────── Announcements tab ───────── */
function loadAnnouncements() {
  const panel = $('#panel-announcements');
  const list = (initiative.announcements || []).slice().reverse();
  const canPost = initiative.status === 'published';
  panel.innerHTML = `<div class="layout-sidebar">
    <div class="stack">${list.length ? list.map((a) => `<div class="card"><div class="card-body"><strong>${esc(a.title)}</strong><div class="text-xs muted mb-2">${esc(timeAgo(a.createdAt))}</div><p class="prose mb-0">${esc(a.message)}</p></div></div>`).join('') : `<div class="card">${emptyState('No announcements yet', 'Send updates like meeting times or what to bring.', '', 'bell')}</div>`}</div>
    <form class="card" id="ann-form" novalidate><div class="card-body stack-sm">
      <h3>New announcement</h3>
      ${canPost ? '' : '<p class="muted text-sm">Announcements can only be sent for published initiatives.</p>'}
      <div class="field"><label for="a-title">Title</label><input class="input" id="a-title" name="title" maxlength="150" required ${canPost ? '' : 'disabled'}></div>
      <div class="field"><label for="a-msg">Message</label><textarea class="textarea" id="a-msg" name="message" rows="5" maxlength="3000" required ${canPost ? '' : 'disabled'}></textarea></div>
      <div class="field"><label for="a-aud">Send to</label><select class="select" id="a-aud" name="audience" ${canPost ? '' : 'disabled'}><option value="all">Everyone registered (incl. pending)</option><option value="approved">Approved volunteers only</option></select></div>
      <div id="ann-notice"></div>
      <button class="btn btn-primary" type="submit" ${canPost ? '' : 'disabled'}>Send announcement</button>
    </div></form></div>`;

  $('#ann-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    withLoading(e.currentTarget.querySelector('[type=submit]'), async () => {
      try {
        const { data } = await api(`/initiatives/${id}/announcements`, { method: 'POST', body });
        toast(`Sent to ${data.recipients} volunteer${data.recipients === 1 ? '' : 's'}`);
        await loadSummary();
        loadAnnouncements();
      } catch (err) {
        notice('#ann-notice', err.message);
      }
    });
  });
}

/* ───────── Tabs ───────── */
const loaders = { participants: loadParticipants, payments: loadPayments, attendance: loadAttendance, announcements: loadAnnouncements };
function showTab(name) {
  state.tab = name;
  $$('#tabs .tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  Object.keys(loaders).forEach((k) => {
    $(`#panel-${k}`).hidden = k !== name;
  });
  Promise.resolve(loaders[name]()).catch((err) => {
    $(`#panel-${name}`).innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
  });
}
$$('#tabs .tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

async function refresh() {
  await loadSummary();
  showTab(state.tab);
}

try {
  if (!id) throw new Error('This link is missing an initiative ID.');
  await refresh();
  if (param('tab') && loaders[param('tab')]) showTab(param('tab'));
} catch (err) {
  $('#summary').innerHTML = emptyState('Cannot manage this initiative', err.message, '<a class="btn btn-primary" href="/host.html">Back to host dashboard</a>');
  $('#tabs').hidden = true;
}
