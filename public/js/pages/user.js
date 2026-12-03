// Public profile of a user (user.html?id=...)
import { api } from '/js/api.js';
import { initPage, getMeta, esc, icon, avatar, loading, emptyState, fmtDate, param, $ } from '/js/ui.js';
import { cardsGrid } from '/js/cards.js';

await initPage();
const meta = await getMeta();
const root = $('#root');
root.innerHTML = loading();

try {
  const { data } = await api(`/users/${encodeURIComponent(param('id') || '')}`);
  const u = data.user;
  const v = u.verification || {};
  document.title = `${u.fullName} — GoodNeighbor Health`;
  const chips = (arr) => (arr?.length ? `<div class="chips">${arr.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : '<span class="muted text-sm">Not shared</span>');

  root.innerHTML = `
    <div class="card mb-3"><div class="card-body row" style="gap:24px;align-items:center">
      ${avatar(u, 'lg')}
      <div style="flex:1;min-width:220px">
        <h1 class="mb-0">${esc(u.fullName)}</h1>
        <div class="row text-sm muted mt-2">
          ${v.status === 'verified' ? `<span class="badge badge-green">${icon('verified', 14)} Verified ${esc(v.profession || (v.type === 'student' ? 'health student' : 'professional'))}</span>` : ''}
          ${u.city ? `<span>${icon('pin', 14)} ${esc(u.city)}</span>` : ''}
          <span>Member since ${esc(fmtDate(u.createdAt))}</span>
        </div>
      </div>
      <div class="row" style="gap:28px">
        <div class="stat" style="padding:0"><strong>${data.stats.attended}</strong><span>attended</span></div>
        <div class="stat stat-coral" style="padding:0"><strong>${data.stats.hosted}</strong><span>hosted</span></div>
      </div>
    </div></div>
    <div class="grid grid-3 mb-3">
      <div class="card"><div class="card-body"><h3>About</h3>${u.bio ? `<p class="prose mb-0">${esc(u.bio)}</p>` : '<span class="muted text-sm">No bio yet.</span>'}</div></div>
      <div class="card"><div class="card-body"><h3>Interests</h3>${chips(u.interests)}</div></div>
      <div class="card"><div class="card-body"><h3>Skills</h3>${chips(u.skills)}</div></div>
    </div>
    <h2>Initiatives hosted</h2>
    ${data.hosted.length ? cardsGrid(data.hosted, meta.categories) : `<div class="card">${emptyState('No initiatives hosted yet', '', '', 'heart')}</div>`}`;
} catch (err) {
  root.innerHTML = emptyState(err.status === 404 ? 'User not found' : 'Could not load this profile', err.status === 404 ? 'This account may not exist or is no longer active.' : err.message, '<a class="btn btn-primary" href="/explore.html">Explore initiatives</a>', 'user');
}
