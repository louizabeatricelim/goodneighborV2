// Notifications: all / unread, mark read
import { api } from '/js/api.js';
import { initPage, esc, icon, loading, emptyState, toast, timeAgo, $, $$ } from '/js/ui.js';
import { renderPager } from '/js/cards.js';

await initPage({ requireAuth: true });
const state = { unread: false, page: 1 };

const ICONS = {
  registration_approved: 'check', registration_declined: 'x', registration_cancelled: 'x', registration_submitted: 'calendar', new_registration: 'users',
  attendance: 'heart', announcement: 'bell', initiative_updated: 'calendar', initiative_cancelled: 'x',
  payment_submitted: 'peso', payment_confirmed: 'peso', payment_rejected: 'peso', verification_approved: 'verified', verification_rejected: 'shield', organization: 'building',
};

async function load() {
  $('#list').innerHTML = loading();
  try {
    const { data, meta } = await api('/notifications', { query: { unread: state.unread ? 'true' : undefined, page: state.page } });
    $('#read-all').disabled = !meta.unread;
    $('#list').innerHTML = data.length
      ? `<div class="list-rows">${data.map((n) => `<a href="${esc(n.link || '#')}" data-id="${esc(n._id)}" data-read="${n.read}" class="${n.read ? '' : 'unread'}" style="align-items:flex-start">
          <span class="icon-circle" style="background:${n.read ? 'var(--gray-light)' : 'var(--teal-light)'};color:var(--teal);flex-shrink:0">${icon(ICONS[n.type] || 'bell', 16)}</span>
          <div style="flex:1;min-width:0">
            <div class="row-between"><strong>${esc(n.title)}</strong><span class="text-xs muted">${esc(timeAgo(n.createdAt))}</span></div>
            <div class="text-sm muted prose">${esc(n.message)}</div>
          </div>
          ${n.read ? '' : '<span class="dot" style="margin-top:8px;animation:none" aria-label="Unread"></span>'}
        </a>`).join('')}</div>`
      : emptyState(state.unread ? "You're all caught up!" : 'No notifications yet', 'Updates about your registrations and initiatives show up here.', '', 'bell');

    // Opening a notification marks it as read first
    $$('[data-id]').forEach((a) =>
      a.addEventListener('click', async (e) => {
        if (a.dataset.read === 'true') return;
        e.preventDefault();
        try {
          await api(`/notifications/${a.dataset.id}/read`, { method: 'POST' });
        } catch {
          /* still open the link */
        }
        location.href = a.getAttribute('href');
      })
    );
    renderPager('#pager', meta, (p) => {
      state.page = p;
      load();
    });
  } catch (err) {
    $('#list').innerHTML = `<div class="card-body"><div class="notice notice-error mb-0">${esc(err.message)}</div></div>`;
  }
}

$$('#tabs .tab').forEach((tab) =>
  tab.addEventListener('click', () => {
    $$('#tabs .tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    state.unread = tab.dataset.tab === 'unread';
    state.page = 1;
    load();
  })
);

$('#read-all').addEventListener('click', async () => {
  try {
    const { data } = await api('/notifications/read-all', { method: 'POST' });
    toast(`${data.updated} marked as read`);
    const badge = $('#bell-count');
    if (badge) badge.hidden = true;
    load();
  } catch (err) {
    toast(err.message, 'error');
  }
});

load();
