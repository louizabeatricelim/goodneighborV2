// Admin page: one tab per area. Each tab has optional filters + a list + actions.
import { api, session } from '/js/api.js';
import {
  initPage, getMeta, esc, icon, avatar, loading, emptyState, toast, withLoading,
  fmtDate, fmtDateTime, fmtRange, timeAgo, peso, statusBadge, $, $$,
} from '/js/ui.js';
import { renderPager, openModal, placeText } from '/js/cards.js';

const me = await initPage({ active: 'admin', adminOnly: true });
const meta = await getMeta();
const state = { tab: new URLSearchParams(location.search).get('tab') || 'overview', page: 1, filters: {} };

const panel = $('#panel');
const badge = (text, color) => `<span class="badge badge-${color}">${esc(text)}</span>`;
const table = (head, rows) => `<div class="card table-wrap"><table class="table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const reason = (label, min = 0) => `<div class="field"><label for="m-reason">${esc(label)} ${min ? '<span class="req">*</span>' : ''}</label><textarea class="textarea" id="m-reason" name="reason" rows="3" maxlength="1000" ${min ? `minlength="${min}" required` : ''}></textarea></div>`;

/** Simple filter bar: fields = [{ name, label, type: 'search'|'select', options }] */
function renderFilters(fields) {
  $('#filters').innerHTML = fields.length
    ? `<form class="card filters" id="filter-form" style="grid-template-columns:repeat(${fields.length},minmax(0,1fr))">${fields.map((f) => `<div class="field"><label for="f-${f.name}">${esc(f.label)}</label>${
        f.type === 'select'
          ? `<select class="select" id="f-${f.name}" name="${f.name}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(state.filters[f.name] ?? f.default ?? '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
          : `<input class="input" id="f-${f.name}" name="${f.name}" type="search" maxlength="100" placeholder="${esc(f.placeholder || '')}" value="${esc(state.filters[f.name] || '')}">`
      }</div>`).join('')}</form>`
    : '';
  let t;
  $('#filter-form')?.addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.filters = Object.fromEntries(new FormData(e.currentTarget || $('#filter-form')));
      state.page = 1;
      tabs[state.tab].load();
    }, e.target.type === 'search' ? 350 : 0);
  });
  $('#filter-form')?.addEventListener('submit', (e) => e.preventDefault());
}

async function list(path, extra = {}) {
  const { data, meta: pageMeta } = await api(path, { query: { ...state.filters, ...extra, page: state.page } });
  renderPager('#pager', pageMeta, (p) => {
    state.page = p;
    tabs[state.tab].load();
  });
  return data;
}

/** Fetch a private file with the admin's token and show it (image) or open it (PDF) */
async function openPrivateFile(url, title) {
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${session.token}` } });
    if (!res.ok) throw new Error('Could not open the file');
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    if (blob.type === 'application/pdf') {
      window.open(href, '_blank', 'noopener');
      return;
    }
    await openModal({ title, fields: `<img src="${href}" alt="${esc(title)}" style="max-height:65vh;margin:0 auto;border-radius:10px">`, submitLabel: 'Done' });
    URL.revokeObjectURL(href);
  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ═════════ Overview ═════════ */
async function loadOverview() {
  renderFilters([]);
  $('#pager').innerHTML = '';
  const { data: s } = await api('/admin/stats');
  const stat = (n, label, cls = '') => `<div class="card stat ${cls}"><strong>${n}</strong><span>${label}</span></div>`;
  const pay = s.payments || {};
  panel.innerHTML = `
    ${s.pendingVerifications ? `<a class="notice notice-warn row-between" style="display:flex" href="?tab=verifications"><span>${icon('shield', 16)} <strong>${s.pendingVerifications}</strong> verification request${s.pendingVerifications > 1 ? 's' : ''} waiting for review</span><span>Review →</span></a>` : ''}
    <h2>Users</h2>
    <div class="grid grid-4 mb-3">${stat(s.users.total, 'Total users')}${stat(s.users.newLast30Days, 'New in the last 30 days', 'stat-coral')}${stat(s.users.verifiedProfessionals, 'Verified professionals')}${stat(s.users.suspended, 'Suspended', 'stat-amber')}</div>
    <h2>Initiatives</h2>
    <div class="grid grid-4 mb-3">${stat(s.initiatives.upcoming, 'Upcoming')}${stat(s.initiatives.published, 'Published (all time)')}${stat(s.initiatives.completed, 'Completed', 'stat-coral')}${stat(s.initiatives.cancelled, 'Cancelled', 'stat-amber')}</div>
    <h2>Registrations & payments</h2>
    <div class="grid grid-4 mb-3">${stat(s.registrations.total, 'Registrations')}${stat(s.registrations.attended || 0, 'Attended', 'stat-coral')}${stat(pay.pending?.count || 0, 'Payments pending', 'stat-amber')}${stat(peso(pay.confirmed?.amount || 0), 'Confirmed payments')}</div>
    <div class="grid grid-2">${stat(s.organizations, 'Active organizations')}${stat(s.emailFailuresLast30Days, 'Email failures (30 days)', s.emailFailuresLast30Days ? 'stat-amber' : '')}</div>`;
}

/* ═════════ Verifications ═════════ */
async function loadVerifications() {
  renderFilters([{ name: 'status', label: 'Status', type: 'select', default: 'pending', options: [['pending', 'Waiting for review'], ['verified', 'Approved'], ['rejected', 'Rejected'], ['all', 'All']] }]);
  panel.innerHTML = loading();
  const items = await list('/admin/verifications');
  panel.innerHTML = items.length
    ? table(['Applicant', 'Type', 'Profession', 'Submitted', 'Status', ''], items.map((v) => `<tr>
        <td><div class="row" style="flex-wrap:nowrap">${avatar(v.user, 'sm')}<div><strong>${esc(v.user?.fullName)}</strong><div class="text-xs muted">${esc(v.user?.email)}</div></div></div></td>
        <td>${v.professionalType === 'student' ? 'Health student' : 'Licensed'}</td>
        <td>${esc(v.profession)}</td>
        <td class="text-sm">${esc(timeAgo(v.createdAt))}</td>
        <td>${badge(v.status, { pending: 'amber', verified: 'green', rejected: 'red' }[v.status])}${v.reviewedBy ? `<div class="text-xs muted">by ${esc(v.reviewedBy.fullName)}</div>` : ''}</td>
        <td><button class="btn ${v.status === 'pending' ? 'btn-teal' : 'btn-ghost'} btn-sm" data-review="${esc(v._id)}">${v.status === 'pending' ? 'Review' : 'View'}</button></td>
      </tr>`))
    : `<div class="card">${emptyState('No requests here', state.filters.status && state.filters.status !== 'pending' ? '' : 'All caught up!', '', 'shield')}</div>`;
  $$('[data-review]').forEach((b) => b.addEventListener('click', () => reviewVerification(b.dataset.review)));
}

async function reviewVerification(vid) {
  const { data: v } = await api(`/admin/verifications/${vid}`);
  const row = (label, value) => (value ? `<div class="meta-box"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>` : '');
  const fields = `<div class="grid grid-2" style="gap:10px">
      ${row('Name', v.user?.fullName)}${row('Email', v.user?.email)}
      ${row('Type', v.professionalType === 'student' ? 'Health student' : 'Licensed professional')}${row('Profession / program', v.profession)}
      ${row('PRC license number', v.prcLicenseNumber)}${row('License expiry', v.licenseExpiry && fmtDate(v.licenseExpiry))}
      ${row('School', v.school)}${row('Year level', v.yearLevel)}
    </div>
    ${v.notes ? `<p class="text-sm"><strong>Notes:</strong> ${esc(v.notes)}</p>` : ''}
    <div><strong class="text-sm">Documents</strong><div class="row mt-2">${(v.documents || []).map((d, i) => `<button type="button" class="btn btn-secondary btn-sm" data-doc="${esc(d.fileId)}">${icon(d.contentType === 'application/pdf' ? 'list' : 'upload', 14)} ${esc(d.originalName || `Document ${i + 1}`)}</button>`).join('') || '<span class="muted text-sm">None</span>'}</div></div>
    <p class="text-xs muted mb-0">Check the PRC number on the PRC verification site before approving. Viewing this request is logged.</p>
    ${v.status !== 'pending' ? `<div class="notice notice-info mb-0">Already ${esc(v.status)}${v.rejectionReason ? `: ${esc(v.rejectionReason)}` : ''}.</div>` : ''}`;

  // Wire up document buttons once the modal is in the page
  setTimeout(() => $$('[data-doc]').forEach((b) => b.addEventListener('click', () => openPrivateFile(`/api/admin/verifications/${v._id}/documents/${b.dataset.doc}`, 'Verification document'))), 0);

  if (v.status !== 'pending') {
    await openModal({ title: 'Verification request', fields, submitLabel: 'Done' });
    return;
  }
  const choice = await openModal({
    title: 'Review verification',
    fields: `${fields}<div class="radio-cards"><label class="radio-card"><input type="radio" name="decision" value="approve" checked><strong>Approve</strong><span class="text-sm muted">Give a verified badge</span></label><label class="radio-card"><input type="radio" name="decision" value="reject"><strong>Reject</strong><span class="text-sm muted">Reason required</span></label></div>${reason('Reason (required when rejecting)')}`,
    submitLabel: 'Submit decision',
    onSubmit: async (vals) => {
      if (vals.decision === 'reject') {
        if ((vals.reason || '').trim().length < 5) throw new Error('Write a reason of at least 5 characters so the applicant knows what to fix.');
        await api(`/admin/verifications/${v._id}/reject`, { method: 'POST', body: { reason: vals.reason } });
      } else {
        await api(`/admin/verifications/${v._id}/approve`, { method: 'POST' });
      }
    },
  });
  if (choice) {
    toast(choice.decision === 'reject' ? 'Request rejected' : 'Professional verified');
    refreshCount();
    loadVerifications();
  }
}

/* ═════════ Users ═════════ */
async function loadUsers() {
  renderFilters([
    { name: 'q', label: 'Search', type: 'search', placeholder: 'Name or email' },
    { name: 'status', label: 'Account', type: 'select', options: [['', 'All'], ['active', 'Active'], ['suspended', 'Suspended']] },
    { name: 'role', label: 'Role', type: 'select', options: [['', 'All'], ['user', 'User'], ['admin', 'Admin']] },
    { name: 'verification', label: 'Verification', type: 'select', options: [['', 'All'], ['verified', 'Verified'], ['pending', 'Pending'], ['rejected', 'Rejected'], ['not_submitted', 'Not submitted']] },
  ]);
  panel.innerHTML = loading();
  const items = await list('/admin/users');
  panel.innerHTML = items.length
    ? table(['User', 'Role', 'Verification', 'Joined', 'Account', ''], items.map((u) => `<tr>
        <td><div class="row" style="flex-wrap:nowrap">${avatar(u, 'sm')}<div><strong>${esc(u.fullName)}</strong><div class="text-xs muted">${esc(u.email)}</div></div></div></td>
        <td>${u.role === 'admin' ? badge('Admin', 'purple') : 'User'}</td>
        <td>${u.verification?.status === 'verified' ? badge(u.verification.profession || 'Verified', 'green') : `<span class="text-sm muted">${esc((u.verification?.status || 'not_submitted').replace('_', ' '))}</span>`}</td>
        <td class="text-sm">${esc(fmtDate(u.createdAt))}</td>
        <td>${u.accountStatus === 'suspended' ? badge('Suspended', 'red') : badge('Active', 'green')}${u.suspendedReason ? `<div class="text-xs muted">${esc(u.suspendedReason)}</div>` : ''}</td>
        <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          <button class="btn btn-ghost btn-sm" data-user="${esc(u._id)}">Details</button>
          ${u.role === 'admin' || u._id === me._id ? '' : u.accountStatus === 'suspended'
            ? `<button class="btn btn-teal btn-sm" data-status="active" data-id="${esc(u._id)}" data-name="${esc(u.fullName)}">Reactivate</button>`
            : `<button class="btn btn-danger btn-sm" data-status="suspended" data-id="${esc(u._id)}" data-name="${esc(u.fullName)}">Suspend</button>`}
        </div></td>
      </tr>`))
    : `<div class="card">${emptyState('No users match', '', '', 'users')}</div>`;

  $$('[data-status]').forEach((b) => b.addEventListener('click', async () => {
    const suspend = b.dataset.status === 'suspended';
    const ok = await openModal({
      title: `${suspend ? 'Suspend' : 'Reactivate'} ${b.dataset.name}?`,
      intro: suspend ? 'They will be logged out everywhere and cannot log in until reactivated. Their history is kept.' : 'They will be able to log in again.',
      fields: suspend ? reason('Reason (kept for the record)', 3) : '',
      submitLabel: suspend ? 'Suspend account' : 'Reactivate',
      danger: suspend,
      onSubmit: (v) => api(`/admin/users/${b.dataset.id}/status`, { method: 'PATCH', body: { status: b.dataset.status, reason: v.reason } }),
    });
    if (ok) {
      toast(suspend ? 'Account suspended' : 'Account reactivated');
      loadUsers();
    }
  }));
  $$('[data-user]').forEach((b) => b.addEventListener('click', () => userDetails(b.dataset.user)));
}

async function userDetails(uid) {
  const { data } = await api(`/admin/users/${uid}`);
  const u = data.user;
  const regs = Object.entries(data.registrations).map(([k, n]) => `${esc(k)}: <strong>${n}</strong>`).join(' · ') || 'None';
  const verified = u.verification?.status === 'verified';
  const action = await openModal({
    title: u.fullName,
    fields: `<div class="text-sm stack-sm">
        <div>${esc(u.email)}${u.phone ? ` · ${esc(u.phone)}` : ''}${u.city ? ` · ${esc(u.city)}` : ''}</div>
        <div><strong>Registrations:</strong> ${regs}</div>
        <div><strong>Initiatives hosted:</strong> ${data.hosted}</div>
        <div><strong>Verification:</strong> ${esc(u.verification?.status || 'not_submitted')}${verified ? ` (${esc(u.verification.profession)})` : ''}</div>
        <details><summary style="cursor:pointer"><strong>Recent activity (${data.activity.length})</strong></summary><ul class="list mt-2">${data.activity.map((a) => `<li class="text-xs">• ${esc(fmtDateTime(a.createdAt))}: ${esc(a.action)}</li>`).join('') || '<li class="muted">None</li>'}</ul></details>
        <a href="/user.html?id=${esc(u._id)}">Public profile →</a>
      </div>
      ${verified ? `<hr style="border:0;border-top:1px solid var(--border);width:100%">${reason('To remove their verified badge (e.g. expired license), write a reason')}` : ''}`,
    submitLabel: verified ? 'Remove verification' : 'Close',
    danger: verified,
    onSubmit: verified
      ? async (v) => {
          if ((v.reason || '').trim().length < 5) throw new Error('Write a reason (at least 5 characters) to remove the verification, or click Close.');
          await api(`/admin/users/${u._id}/revoke-verification`, { method: 'POST', body: { reason: v.reason } });
        }
      : undefined,
  });
  if (action && verified) {
    toast('Verification removed');
    loadUsers();
  }
}

/* ═════════ Initiatives ═════════ */
async function loadInitiatives() {
  renderFilters([
    { name: 'q', label: 'Search', type: 'search', placeholder: 'Title' },
    { name: 'status', label: 'Status', type: 'select', default: 'published', options: [['published', 'Published'], ['draft', 'Drafts'], ['cancelled', 'Cancelled'], ['all', 'All']] },
    { name: 'category', label: 'Category', type: 'select', options: [['', 'All'], ...Object.entries(meta.categories)] },
  ]);
  panel.innerHTML = loading();
  const items = await list('/admin/initiatives');
  panel.innerHTML = items.length
    ? table(['Initiative', 'Host', 'Schedule', 'Slots', 'Status', ''], items.map((i) => `<tr>
        <td><a href="/initiative.html?id=${esc(i._id)}"><strong>${esc(i.title)}</strong></a><div class="text-xs muted">${esc(meta.categories[i.category] || '–')} · ${esc(placeText(i.location))}</div></td>
        <td class="text-sm">${esc(i.host?.fullName)}<div class="text-xs muted">${esc(i.hostEmail || '')}</div></td>
        <td class="text-sm">${esc(fmtRange(i.startAt, i.endAt))}</td>
        <td class="text-sm">${i.capacity ? `${i.slotsTaken}/${i.capacity}` : '–'}</td>
        <td>${statusBadge(i.displayStatus)}${i.payment?.isPaid ? ` ${badge(peso(i.payment.fee), 'coral')}` : ''}</td>
        <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          ${i.status === 'published' ? `<a class="btn btn-ghost btn-sm" href="/manage.html?id=${esc(i._id)}">Manage</a>` : ''}
          ${i.status === 'published' && i.displayStatus !== 'completed' ? `<button class="btn btn-danger btn-sm" data-cancel="${esc(i._id)}" data-title="${esc(i.title)}">Cancel</button>` : ''}
        </div></td>
      </tr>`))
    : `<div class="card">${emptyState('No initiatives match', '', '', 'calendar')}</div>`;

  $$('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await openModal({
      title: `Cancel "${b.dataset.title}"?`,
      intro: 'Use this for unsafe, fake or inappropriate initiatives. The host and all registered volunteers are notified. History is kept.',
      fields: reason('Reason (shown to the host and volunteers)', 3),
      submitLabel: 'Cancel initiative',
      danger: true,
      onSubmit: (v) => api(`/initiatives/${b.dataset.cancel}/cancel`, { method: 'POST', body: { reason: v.reason } }),
    });
    if (ok) {
      toast('Initiative cancelled');
      loadInitiatives();
    }
  }));
}

/* ═════════ Organizations ═════════ */
async function loadOrganizations() {
  renderFilters([
    { name: 'q', label: 'Search', type: 'search', placeholder: 'Organization name' },
    { name: 'status', label: 'Status', type: 'select', options: [['all', 'All'], ['active', 'Active'], ['deactivated', 'Deactivated']] },
  ]);
  panel.innerHTML = loading();
  const items = await list('/admin/organizations');
  panel.innerHTML = items.length
    ? table(['Organization', 'Created by', 'Members', 'Verification', 'Status', ''], items.map((o) => `<tr>
        <td><a href="/organization.html?id=${esc(o._id)}"><strong>${esc(o.name)}</strong></a><div class="text-xs muted">${esc(meta.organizationTypes[o.type] || o.type)}${o.location ? ` · ${esc(o.location)}` : ''}</div></td>
        <td class="text-sm">${esc(o.createdBy?.fullName || '')}<div class="text-xs muted">${esc(o.createdBy?.email || '')}</div></td>
        <td>${o.memberCount}</td>
        <td>${o.verificationStatus === 'verified' ? badge('Verified', 'green') : badge('Unverified', 'gray')}</td>
        <td>${o.status === 'active' ? badge('Active', 'green') : badge('Deactivated', 'red')}${o.deactivatedReason ? `<div class="text-xs muted">${esc(o.deactivatedReason)}</div>` : ''}</td>
        <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          <button class="btn ${o.verificationStatus === 'verified' ? 'btn-ghost' : 'btn-teal'} btn-sm" data-verify="${o.verificationStatus === 'verified' ? 'unverified' : 'verified'}" data-id="${esc(o._id)}">${o.verificationStatus === 'verified' ? 'Unverify' : 'Verify'}</button>
          ${o.status === 'active'
            ? `<button class="btn btn-danger btn-sm" data-deactivate="${esc(o._id)}" data-name="${esc(o.name)}">Deactivate</button>`
            : `<button class="btn btn-secondary btn-sm" data-reactivate="${esc(o._id)}">Reactivate</button>`}
        </div></td>
      </tr>`))
    : `<div class="card">${emptyState('No organizations match', '', '', 'building')}</div>`;

  const patch = async (oid, body, msg) => {
    try {
      await api(`/admin/organizations/${oid}`, { method: 'PATCH', body });
      toast(msg);
      loadOrganizations();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  $$('[data-verify]').forEach((b) => b.addEventListener('click', () => withLoading(b, () => patch(b.dataset.id, { verificationStatus: b.dataset.verify }, b.dataset.verify === 'verified' ? 'Organization verified' : 'Verification removed'))));
  $$('[data-reactivate]').forEach((b) => b.addEventListener('click', () => withLoading(b, () => patch(b.dataset.reactivate, { status: 'active' }, 'Organization reactivated'))));
  $$('[data-deactivate]').forEach((b) => b.addEventListener('click', async () => {
    let cancelledCount = 0;
    const ok = await openModal({
      title: `Deactivate ${b.dataset.name}?`,
      intro: 'It disappears from the organization list and its members can no longer host under it. <strong>Its upcoming initiatives are cancelled</strong> and their volunteers are notified. Past initiatives and all history are kept.',
      fields: reason('Reason (shown to its owners and volunteers)', 3),
      submitLabel: 'Deactivate',
      danger: true,
      onSubmit: async (v) => {
        const { data } = await api(`/admin/organizations/${b.dataset.deactivate}`, { method: 'PATCH', body: { status: 'deactivated', reason: v.reason } });
        cancelledCount = data.cancelledInitiatives;
      },
    });
    if (ok) {
      toast(`Organization deactivated${cancelledCount ? ` · ${cancelledCount} upcoming initiative${cancelledCount > 1 ? 's' : ''} cancelled` : ''}`);
      loadOrganizations();
    }
  }));
}

/* ═════════ Payments ═════════ */
async function loadPayments() {
  renderFilters([{ name: 'status', label: 'Status', type: 'select', options: [['all', 'All'], ['pending', 'Pending'], ['confirmed', 'Confirmed'], ['rejected', 'Rejected']] }]);
  panel.innerHTML = loading();
  const items = await list('/admin/payments');
  panel.innerHTML = items.length
    ? `<p class="muted text-sm">Hosts confirm payments themselves. Use this to spot problems (e.g. many rejected payments or AI warnings).</p>
      ${table(['Volunteer', 'Initiative', 'Amount', 'Submitted', 'Status', ''], items.map((p) => `<tr>
        <td>${esc(p.user?.fullName)}</td>
        <td><a href="/initiative.html?id=${esc(p.initiative?._id)}">${esc(p.initiative?.title)}</a></td>
        <td>${peso(p.amount)}<div class="text-xs muted">${esc(meta.paymentProviders[p.provider] || p.provider)}</div></td>
        <td class="text-sm">${esc(timeAgo(p.createdAt))}</td>
        <td>${badge(p.status, { pending: 'amber', confirmed: 'green', rejected: 'red' }[p.status])}${p.aiAnalysis?.flags?.length ? `<div class="text-xs bad">⚠ ${p.aiAnalysis.flags.length} warning${p.aiAnalysis.flags.length > 1 ? 's' : ''}</div>` : ''}</td>
        <td><button class="btn btn-ghost btn-sm" data-receipt="${esc(p._id)}">Receipt</button></td>
      </tr>`))}`
    : `<div class="card">${emptyState('No payments', '', '', 'peso')}</div>`;
  $$('[data-receipt]').forEach((b) => b.addEventListener('click', () => openPrivateFile(`/api/payments/${b.dataset.receipt}/receipt`, 'Payment receipt')));
}

/* ═════════ Activity log ═════════ */
async function loadActivity() {
  renderFilters([{ name: 'action', label: 'Type of action', type: 'select', options: [['', 'All'], ['user.', 'Accounts'], ['initiative.', 'Initiatives'], ['registration.', 'Registrations'], ['attendance.', 'Attendance'], ['payment.', 'Payments'], ['verification.', 'Verification requests'], ['organization.', 'Organizations'], ['admin.', 'Admin actions'], ['ai.', 'AI assistant']] }]);
  panel.innerHTML = loading();
  const items = await list('/admin/activity');
  panel.innerHTML = items.length
    ? table(['When', 'Who', 'Action', 'Details'], items.map((a) => `<tr>
        <td class="text-sm" style="white-space:nowrap">${esc(fmtDateTime(a.createdAt))}</td>
        <td class="text-sm">${esc(a.actor?.fullName || 'System')}${a.actor?.role === 'admin' ? ` ${badge('admin', 'purple')}` : ''}</td>
        <td><code class="text-sm">${esc(a.action)}</code></td>
        <td class="text-xs muted">${esc(a.resourceType || '')}${a.metadata && Object.keys(a.metadata).length ? ` · ${esc(JSON.stringify(a.metadata).slice(0, 120))}` : ''}</td>
      </tr>`))
    : `<div class="card">${emptyState('No activity yet', '', '', 'history')}</div>`;
}

/* ═════════ Tabs ═════════ */
const tabs = {
  overview: { load: loadOverview },
  verifications: { load: loadVerifications },
  users: { load: loadUsers },
  initiatives: { load: loadInitiatives },
  organizations: { load: loadOrganizations },
  payments: { load: loadPayments },
  activity: { load: loadActivity },
};

function showTab(name) {
  if (!tabs[name]) name = 'overview';
  state.tab = name;
  state.page = 1;
  state.filters = {};
  $$('#tabs .tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  history.replaceState(null, '', name === 'overview' ? location.pathname : `?tab=${name}`);
  $('#pager').innerHTML = '';
  Promise.resolve(tabs[name].load()).catch((err) => {
    panel.innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
  });
}
$$('#tabs .tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

async function refreshCount() {
  try {
    const { meta: m } = await api('/admin/verifications', { query: { status: 'pending', limit: 1 } });
    $('#ver-count').textContent = m.total;
    $('#ver-count').hidden = !m.total;
  } catch {
    /* not important */
  }
}

refreshCount();
showTab(state.tab);
