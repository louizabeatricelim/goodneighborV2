// Host dashboard: my stats + my initiatives by tab, with quick actions
import { api } from '/js/api.js';
import { initPage, getMeta, esc, loading, emptyState, toast, fmtRange, statusBadge, $, $$ } from '/js/ui.js';
import { renderPager, placeText, openModal } from '/js/cards.js';

await initPage({ active: 'host', requireAuth: true });
const meta = await getMeta();
const state = { tab: 'all', page: 1 };

async function loadStats() {
  try {
    const { data: s } = await api('/initiatives/mine/stats');
    const stat = (n, label, cls = '') => `<div class="card stat ${cls}"><strong>${n}</strong><span>${label}</span></div>`;
    $('#stats').innerHTML = `<div class="grid grid-4">
      ${stat(s.initiatives.upcoming + s.initiatives.ongoing, 'Upcoming & ongoing')}
      ${stat(s.registrations.pending, 'Volunteers to review', 'stat-amber')}
      ${stat(s.pendingPayments, 'Payments to verify', 'stat-coral')}
      ${stat(s.attendance.rate === null ? '–' : `${s.attendance.rate}%`, 'Attendance rate')}
    </div>`;
    // Tell the user which categories need verification first
    const locked = Object.entries(s.canHost).filter(([, ok]) => !ok).map(([k]) => meta.categories[k]);
    $('#verify-tip').innerHTML = locked.length
      ? `<div class="notice notice-info">To host <strong>${esc(locked.join(', '))}</strong>, get verified as a health professional or student first. <a href="/profile.html#verification">Apply for verification →</a></div>`
      : '';
  } catch (err) {
    $('#stats').innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
  }
}

function countsText(c = {}) {
  const parts = [];
  if (c.pending) parts.push(`<span class="badge badge-amber">${c.pending} to review</span>`);
  const going = (c.approved || 0) + (c.attended || 0) + (c.absent || 0);
  if (going) parts.push(`<span class="badge badge-green">${going} approved</span>`);
  if (c.pendingPayments) parts.push(`<span class="badge badge-coral">${c.pendingPayments} payment${c.pendingPayments > 1 ? 's' : ''} to verify</span>`);
  return parts.join(' ');
}

async function loadList() {
  $('#list').innerHTML = loading();
  try {
    const { data, meta: pageMeta } = await api('/initiatives/mine', { query: { tab: state.tab, page: state.page } });
    if (!data.length) {
      $('#list').innerHTML = `<div class="card">${emptyState(state.tab === 'all' ? "You haven't created an initiative yet" : 'Nothing in this tab', 'Medical missions, blood drives, health talks: start one in a few minutes.', '<a class="btn btn-primary" href="/initiative-form.html">+ New initiative</a>', 'plus')}</div>`;
      $('#pager').innerHTML = '';
      return;
    }
    $('#list').innerHTML = `<div class="card table-wrap"><table class="table">
      <thead><tr><th>Initiative</th><th>Schedule</th><th>Slots</th><th>Status</th><th></th></tr></thead>
      <tbody>${data.map((i) => `<tr>
        <td><a href="/initiative.html?id=${esc(i._id)}"><strong>${esc(i.title)}</strong></a>
          <div class="text-xs muted">${esc(meta.categories[i.category] || 'No category yet')} · ${esc(placeText(i.location))}</div>
          <div class="row mt-2" style="gap:6px">${countsText(i.counts)}</div></td>
        <td class="text-sm">${esc(fmtRange(i.startAt, i.endAt))}</td>
        <td class="text-sm">${i.capacity ? `${i.slotsTaken}/${i.capacity}` : '–'}</td>
        <td>${statusBadge(i.displayStatus)}</td>
        <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap">
          ${i.status === 'draft'
            ? `<a class="btn btn-secondary btn-sm" href="/initiative-form.html?id=${esc(i._id)}">Continue editing</a><button class="btn btn-ghost btn-sm" data-delete="${esc(i._id)}" data-title="${esc(i.title)}">Delete</button>`
            : `<a class="btn btn-teal btn-sm" href="/manage.html?id=${esc(i._id)}">Manage</a>${['cancelled', 'completed'].includes(i.displayStatus) ? '' : `<a class="btn btn-ghost btn-sm" href="/initiative-form.html?id=${esc(i._id)}">Edit</a>`}`}
        </div></td>
      </tr>`).join('')}</tbody></table></div>`;

    $$('[data-delete]').forEach((b) =>
      b.addEventListener('click', async () => {
        const ok = await openModal({
          title: 'Delete this draft?',
          intro: `<strong>${esc(b.dataset.title)}</strong> will be removed. This can't be undone.`,
          submitLabel: 'Delete draft',
          danger: true,
          onSubmit: () => api(`/initiatives/${b.dataset.delete}`, { method: 'DELETE' }),
        });
        if (ok) {
          toast('Draft deleted');
          loadList();
          loadStats();
        }
      })
    );
    renderPager('#pager', pageMeta, (p) => {
      state.page = p;
      loadList();
    });
  } catch (err) {
    $('#list').innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
  }
}

$$('#tabs .tab').forEach((tab) =>
  tab.addEventListener('click', () => {
    $$('#tabs .tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    state.tab = tab.dataset.tab;
    state.page = 1;
    loadList();
  })
);

loadStats();
loadList();
