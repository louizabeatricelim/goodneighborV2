// My history: all my registrations, filtered by upcoming/past and status
import { api } from '/js/api.js';
import { initPage, esc, loading, emptyState, fmtRange, fmtDate, regBadge, payBadge, $, $$ } from '/js/ui.js';
import { renderPager, placeText } from '/js/cards.js';

await initPage({ requireAuth: true });
const state = { scope: 'all', status: '', page: 1 };

function detail(r) {
  if (r.status === 'declined' && r.declineReason) return `Declined: ${r.declineReason}`;
  if (r.status === 'cancelled') return `Cancelled ${fmtDate(r.cancelledAt)}${r.cancellationReason ? ` · ${r.cancellationReason}` : ''}`;
  if (r.status === 'attended') return `Attendance recorded ${fmtDate(r.attendanceMarkedAt)}`;
  return `Registered ${fmtDate(r.createdAt)}`;
}

async function load() {
  $('#list').innerHTML = loading();
  try {
    const { data, meta } = await api('/registrations/me', { query: { scope: state.scope, status: state.status, page: state.page } });
    $('#summary').innerHTML = `<span class="muted text-sm">${meta.total} registration${meta.total === 1 ? '' : 's'}</span>`;
    $('#list').innerHTML = data.length
      ? `<div class="card list-rows">${data.map((r) => {
          const i = r.initiative || {};
          return `<a href="/initiative.html?id=${esc(i._id)}">
            <div style="flex:1;min-width:0">
              <strong>${esc(i.title || 'Removed initiative')}</strong>
              <div class="text-sm muted">${esc(fmtRange(i.startAt, i.endAt))} · ${esc(placeText(i.location))}</div>
              <div class="text-xs muted">${esc(detail(r))}</div>
            </div>
            <div class="stack-sm" style="align-items:flex-end">${regBadge(r.status)}${r.paymentStatus && r.paymentStatus !== 'not_required' ? payBadge(r.paymentStatus) : ''}${i.displayStatus === 'cancelled' ? '<span class="badge badge-red">Initiative cancelled</span>' : ''}</div>
          </a>`;
        }).join('')}</div>`
      : `<div class="card">${emptyState('Nothing here yet', 'Initiatives you register for will show up here.', '<a class="btn btn-primary" href="/explore.html">Explore initiatives</a>', 'history')}</div>`;
    renderPager('#pager', meta, (p) => {
      state.page = p;
      load();
    });
  } catch (err) {
    $('#list').innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
  }
}

$$('#tabs .tab').forEach((tab) =>
  tab.addEventListener('click', () => {
    $$('#tabs .tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    state.scope = tab.dataset.tab;
    state.page = 1;
    load();
  })
);
$('#status').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  load();
});

load();
