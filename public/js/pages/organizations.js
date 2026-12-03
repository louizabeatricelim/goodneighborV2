// Organizations list + create (organizations.html)
import { api, session } from '/js/api.js';
import { initPage, getMeta, esc, icon, loading, emptyState, toast, $ } from '/js/ui.js';
import { renderPager, openModal } from '/js/cards.js';

await initPage({ active: 'organizations' });
const meta = await getMeta();
const types = meta.organizationTypes;
const form = $('#filters');
const state = { page: 1 };

$('#type').insertAdjacentHTML('beforeend', Object.entries(types).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join(''));

function orgLogo(o, size = 48) {
  return o.logo
    ? `<img src="/api/files/public/${esc(o.logo)}" alt="" style="width:${size}px;height:${size}px;border-radius:12px;object-fit:cover;flex-shrink:0">`
    : `<span class="avatar" style="width:${size}px;height:${size}px;border-radius:12px;background:var(--teal-light);color:var(--teal-dark)">${icon('building', size / 2)}</span>`;
}

async function load() {
  $('#list').innerHTML = loading();
  const v = Object.fromEntries(new FormData(form));
  try {
    const { data, meta: pageMeta } = await api('/organizations', { query: { q: v.q.trim(), type: v.type, page: state.page } });
    $('#list').innerHTML = data.length
      ? `<div class="cards-grid">${data.map((o) => `<a class="card card-link" href="/organization.html?id=${esc(o._id)}"><div class="card-body stack-sm">
          <div class="row" style="flex-wrap:nowrap">${orgLogo(o)}<div style="min-width:0"><strong>${esc(o.name)}</strong>
            <div class="text-xs muted">${esc(types[o.type] || 'Organization')}${o.location ? ` · ${esc(o.location)}` : ''}</div></div></div>
          ${o.verificationStatus === 'verified' ? '<span class="badge badge-green" style="align-self:flex-start">Verified organization</span>' : ''}
          ${o.description ? `<p class="text-sm muted mb-0">${esc(o.description.slice(0, 140))}${o.description.length > 140 ? '…' : ''}</p>` : ''}
        </div></a>`).join('')}</div>`
      : `<div class="card">${emptyState('No organizations found', 'Try another search, or create the first one.', '', 'building')}</div>`;
    renderPager('#pager', pageMeta, (p) => {
      state.page = p;
      load();
    });
  } catch (err) {
    $('#list').innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
  }
}

let typing;
form.addEventListener('input', () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    state.page = 1;
    load();
  }, 350);
});
form.addEventListener('submit', (e) => e.preventDefault());

$('#create-btn').addEventListener('click', async () => {
  if (!session.isLoggedIn) {
    location.href = `/login.html?next=${encodeURIComponent('/organizations.html')}`;
    return;
  }
  let created = null;
  await openModal({
    title: 'Create an organization',
    intro: 'You become its owner. An administrator can mark it as verified later.',
    fields: `<div class="field"><label for="o-name">Organization name <span class="req">*</span></label><input class="input" id="o-name" name="name" minlength="2" maxlength="120" required></div>
      <div class="field"><label for="o-type">Type <span class="req">*</span></label><select class="select" id="o-type" name="type">${Object.entries(types).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></div>
      <div class="field"><label for="o-loc">Location</label><input class="input" id="o-loc" name="location" maxlength="200" placeholder="e.g. Cagayan de Oro"></div>
      <div class="field"><label for="o-desc">Description</label><textarea class="textarea" id="o-desc" name="description" rows="3" maxlength="3000"></textarea></div>
      <div class="field"><label for="o-email">Contact email</label><input class="input" id="o-email" name="email" type="email" maxlength="254"></div>`,
    submitLabel: 'Create organization',
    onSubmit: async (v) => {
      ({ data: created } = await api('/organizations', { method: 'POST', body: { name: v.name, type: v.type, location: v.location, description: v.description, contact: { email: v.email } } }));
    },
  });
  if (created) {
    toast('Organization created');
    location.href = `/organization.html?id=${created._id}`;
  }
});

load();
