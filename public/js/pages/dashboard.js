// Dashboard: my stats, upcoming initiatives, payments to do, latest notifications, new initiatives
import { api } from '/js/api.js';
import { initPage, getMeta, esc, icon, loading, emptyState, fmtRange, timeAgo, peso, regBadge, payBadge, $ } from '/js/ui.js';
import { cardsGrid, placeText } from '/js/cards.js';

const user = await initPage({ active: 'dashboard', requireAuth: true });
$('#greeting').textContent = `Welcome back, ${user.fullName.split(' ')[0]}!`;
const root = $('#root');
root.innerHTML = loading();

try {
  const [{ data }, meta] = await Promise.all([api('/users/me/dashboard'), getMeta()]);
  const s = data.stats;

  const stat = (n, label, cls = '') => `<div class="card stat ${cls}"><strong>${n}</strong><span>${label}</span></div>`;

  const payments = data.paymentAttention.map((r) => {
    const msg = { unpaid: 'Submit your payment proof', pending: 'Payment waiting for host verification', rejected: 'Payment was not accepted. Please resubmit' }[r.paymentStatus];
    return `<a class="notice ${r.paymentStatus === 'pending' ? 'notice-info' : 'notice-warn'} row-between" href="/initiative.html?id=${esc(r.initiative._id)}" style="display:flex">
      <span>${icon('peso', 16)} <strong>${esc(r.initiative.title)}</strong> · ${esc(msg)}</span><span>${peso(r.initiative.fee)} →</span></a>`;
  }).join('');

  const upcoming = data.upcoming.length
    ? `<div class="card list-rows">${data.upcoming.map((r) => `
        <a href="/initiative.html?id=${esc(r.initiative._id)}">
          <div style="flex:1;min-width:0"><strong>${esc(r.initiative.title)}</strong>
            <div class="text-sm muted">${esc(fmtRange(r.initiative.startAt, r.initiative.endAt))} · ${esc(placeText(r.initiative.location))}</div></div>
          ${regBadge(r.status)}${r.paymentStatus !== 'not_required' ? payBadge(r.paymentStatus) : ''}
        </a>`).join('')}</div>`
    : `<div class="card">${emptyState('No upcoming initiatives', 'Find one to join this week.', '<a class="btn btn-primary" href="/explore.html">Explore initiatives</a>', 'calendar')}</div>`;

  const notes = data.notifications.latest.length
    ? `<div class="card list-rows">${data.notifications.latest.map((n) => `
        <a href="${esc(n.link || '/notifications.html')}" class="${n.read ? '' : 'unread'}">
          <div style="min-width:0"><strong class="text-sm">${esc(n.title)}</strong><div class="text-xs muted">${esc(timeAgo(n.createdAt))}</div></div>
        </a>`).join('')}</div>`
    : `<div class="card"><div class="card-body muted text-sm">No notifications yet.</div></div>`;

  root.innerHTML = `
    <div class="grid grid-4 mb-3">
      ${stat(s.upcoming, 'Upcoming (approved)')}
      ${stat(s.pending, 'Waiting for approval', 'stat-amber')}
      ${stat(s.attended, 'Initiatives attended', 'stat-coral')}
      ${stat(s.hosted, 'Initiatives hosted')}
    </div>
    ${payments ? `<div class="mb-3">${payments}</div>` : ''}
    <div class="layout-sidebar mb-3">
      <section><div class="row-between mb-2"><h2 class="mb-0">My upcoming initiatives</h2><a href="/history.html" class="text-sm">See all →</a></div>${upcoming}</section>
      <section><div class="row-between mb-2"><h2 class="mb-0">Notifications</h2><a href="/notifications.html" class="text-sm">${data.notifications.unread ? `${data.notifications.unread} unread →` : 'See all →'}</a></div>${notes}</section>
    </div>
    <section>
      <div class="row-between mb-2"><h2 class="mb-0">Newly posted</h2><a href="/explore.html?sort=newest" class="text-sm">Explore all →</a></div>
      ${data.recentInitiatives.length ? cardsGrid(data.recentInitiatives, meta.categories) : '<p class="muted">No new initiatives right now.</p>'}
    </section>`;
} catch (err) {
  root.innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
}
