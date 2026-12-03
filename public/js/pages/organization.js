// One organization (organization.html?id=...): profile, members, initiatives. Owners/admins can manage it.
import { api } from '/js/api.js';
import { initPage, getMeta, esc, icon, avatar, verifiedTick, loading, emptyState, toast, param, $, $$ } from '/js/ui.js';
import { cardsGrid, openModal } from '/js/cards.js';

const me = await initPage({ active: 'organizations' });
const meta = await getMeta();
const id = param('id');
const root = $('#root');
let org = null;

const ROLE_BADGE = { owner: 'badge-coral', admin: 'badge-blue', member: 'badge-gray' };

function logo(o) {
  return o.logo
    ? `<img src="/api/files/public/${esc(o.logo)}" alt="" style="width:88px;height:88px;border-radius:20px;object-fit:cover">`
    : `<span class="avatar avatar-lg" style="border-radius:20px;background:var(--teal-light);color:var(--teal-dark)">${icon('building', 40)}</span>`;
}

async function load() {
  root.innerHTML = loading();
  try {
    ({ data: org } = await api(`/organizations/${encodeURIComponent(id || '')}`));
  } catch (err) {
    root.innerHTML = emptyState('Organization not found', err.status === 404 ? 'It may have been deactivated.' : err.message, '<a class="btn btn-primary" href="/organizations.html">All organizations</a>', 'building');
    return;
  }
  document.title = `${org.name} — GoodNeighbor Health`;
  const canManage = ['owner', 'admin'].includes(org.myRole) || me?.role === 'admin';
  const isOwner = org.myRole === 'owner' || me?.role === 'admin';
  const c = org.contact || {};

  root.innerHTML = `
    ${org.status === 'deactivated' ? `<div class="notice notice-error">This organization was deactivated by an administrator${org.deactivatedReason ? `: ${esc(org.deactivatedReason)}` : '.'}</div>` : ''}
    <div class="card mb-3"><div class="card-body row" style="gap:24px;align-items:center">
      ${logo(org)}
      <div style="flex:1;min-width:220px">
        <div class="row mb-2"><span class="i-cat">${esc(meta.organizationTypes[org.type] || 'Organization')}</span>${org.verificationStatus === 'verified' ? `<span class="badge badge-green">${icon('verified', 14)} Verified</span>` : '<span class="badge badge-gray">Not yet verified</span>'}</div>
        <h1 class="mb-0">${esc(org.name)}</h1>
        <div class="row text-sm muted mt-2">${org.location ? `<span>${icon('pin', 14)} ${esc(org.location)}</span>` : ''}<span>${icon('users', 14)} ${org.memberCount} member${org.memberCount === 1 ? '' : 's'}</span></div>
      </div>
      <div class="row">
        ${canManage ? '<button class="btn btn-secondary btn-sm" id="edit-btn">Edit</button>' : ''}
        ${canManage && org.status === 'active' ? '<a class="btn btn-primary btn-sm" href="/initiative-form.html">+ Host as this org</a>' : ''}
        ${org.myRole && org.myRole !== 'owner' ? '<button class="btn btn-ghost btn-sm" id="leave-btn">Leave</button>' : ''}
      </div>
    </div></div>

    <div class="layout-sidebar">
      <div class="stack">
        <div class="card"><div class="card-body"><h2>About</h2>${org.description ? `<p class="prose mb-0">${esc(org.description)}</p>` : '<p class="muted mb-0">No description yet.</p>'}
          ${c.email || c.phone || c.website ? `<div class="stack-sm mt-3 text-sm">${c.email ? `<span>${icon('chat', 14)} <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></span>` : ''}${c.phone ? `<span>☎ ${esc(c.phone)}</span>` : ''}${c.website ? `<span>🌐 <a href="${esc(c.website)}" target="_blank" rel="noopener noreferrer">${esc(c.website)}</a></span>` : ''}</div>` : ''}
        </div></div>
        <section><h2>Initiatives</h2>${org.initiatives.length ? cardsGrid(org.initiatives, meta.categories) : `<div class="card">${emptyState('No initiatives yet', canManage ? 'Host one under this organization.' : '', '', 'heart')}</div>`}</section>
      </div>
      <aside class="card sticky">
        <div class="card-header"><h3>Members</h3>${canManage ? '<button class="btn btn-secondary btn-sm" id="add-btn">+ Add</button>' : ''}</div>
        <div class="list-rows">${org.members.map((m) => `<div>
          ${avatar(m.user, 'sm')}
          <div style="flex:1;min-width:0"><a href="/user.html?id=${esc(m.user._id)}"><strong class="text-sm">${esc(m.user.fullName)}</strong></a> ${verifiedTick(m.user)}
            ${m.user.email ? `<div class="text-xs muted">${esc(m.user.email)}</div>` : ''}</div>
          ${isOwner && m.role !== 'owner'
            ? `<select class="select" style="width:auto;padding:4px 30px 4px 10px;font-size:0.8rem" data-role="${esc(m.user._id)}" aria-label="Role">
                ${['member', 'admin', 'owner'].map((r) => `<option value="${r}" ${r === m.role ? 'selected' : ''}>${r === 'owner' ? 'Make owner' : r}</option>`).join('')}</select>`
            : `<span class="badge ${ROLE_BADGE[m.role]}">${esc(m.role)}</span>`}
          ${canManage && m.role !== 'owner' && String(m.user._id) !== String(me?._id) ? `<button class="icon-btn" style="border:0;background:none;width:30px;height:30px" data-remove="${esc(m.user._id)}" data-name="${esc(m.user.fullName)}" aria-label="Remove ${esc(m.user.fullName)}">${icon('x', 16)}</button>` : ''}
        </div>`).join('')}</div>
      </aside>
    </div>`;

  bind();
}

function bind() {
  $('#edit-btn')?.addEventListener('click', async () => {
    const c = org.contact || {};
    const ok = await openModal({
      title: 'Edit organization',
      fields: `<div class="field"><label for="e-name">Name</label><input class="input" id="e-name" name="name" value="${esc(org.name)}" maxlength="120" required></div>
        <div class="field"><label for="e-type">Type</label><select class="select" id="e-type" name="type">${Object.entries(meta.organizationTypes).map(([k, l]) => `<option value="${esc(k)}" ${k === org.type ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="field"><label for="e-loc">Location</label><input class="input" id="e-loc" name="location" value="${esc(org.location || '')}" maxlength="200"></div>
        <div class="field"><label for="e-desc">Description</label><textarea class="textarea" id="e-desc" name="description" rows="4" maxlength="3000">${esc(org.description || '')}</textarea></div>
        <div class="form-grid" style="margin-top:0">
          <div class="field"><label for="e-email">Contact email</label><input class="input" id="e-email" name="email" type="email" value="${esc(c.email || '')}"></div>
          <div class="field"><label for="e-phone">Contact phone</label><input class="input" id="e-phone" name="phone" value="${esc(c.phone || '')}" maxlength="30"></div>
          <div class="field span-2"><label for="e-web">Website</label><input class="input" id="e-web" name="website" value="${esc(c.website || '')}" placeholder="https://"></div>
        </div>
        <div class="field"><label for="e-logo">New logo (optional)</label><input class="input" id="e-logo" name="logoFile" type="file" accept="image/jpeg,image/png,image/webp"></div>`,
      submitLabel: 'Save',
      onSubmit: async (v, f) => {
        const body = { name: v.name, type: v.type, location: v.location, description: v.description, contact: { email: v.email, phone: v.phone, website: v.website } };
        const file = f.elements.logoFile.files[0];
        if (file) {
          const fd = new FormData();
          fd.append('image', file);
          fd.append('purpose', 'logo');
          body.logo = (await api('/files/images', { method: 'POST', form: fd })).data.fileId;
        }
        await api(`/organizations/${org._id}`, { method: 'PATCH', body });
      },
    });
    if (ok) {
      toast('Organization updated');
      load();
    }
  });

  $('#add-btn')?.addEventListener('click', async () => {
    const isOwner = org.myRole === 'owner' || me?.role === 'admin';
    const ok = await openModal({
      title: 'Add a member',
      intro: 'They need a GoodNeighbor account first.',
      fields: `<div class="field"><label for="m-email">Their email</label><input class="input" id="m-email" name="email" type="email" required></div>
        <div class="field"><label for="m-role">Role</label><select class="select" id="m-role" name="role"><option value="member">Member</option>${isOwner ? '<option value="admin">Admin (can manage the organization)</option>' : ''}</select></div>`,
      submitLabel: 'Add member',
      onSubmit: (v) => api(`/organizations/${org._id}/members`, { method: 'POST', body: v }),
    });
    if (ok) {
      toast('Member added');
      load();
    }
  });

  $$('[data-role]').forEach((sel) =>
    sel.addEventListener('change', async () => {
      const role = sel.value;
      if (role === 'owner') {
        const ok = await openModal({
          title: 'Transfer ownership?',
          intro: 'They become the owner, and you become an admin. Only the new owner can undo this.',
          submitLabel: 'Transfer ownership',
          danger: true,
          onSubmit: () => api(`/organizations/${org._id}/members/${sel.dataset.role}`, { method: 'PATCH', body: { role } }),
        });
        if (!ok) return load();
      } else {
        try {
          await api(`/organizations/${org._id}/members/${sel.dataset.role}`, { method: 'PATCH', body: { role } });
        } catch (err) {
          toast(err.message, 'error');
          return load();
        }
      }
      toast('Role updated');
      load();
    })
  );

  $$('[data-remove]').forEach((b) =>
    b.addEventListener('click', async () => {
      const ok = await openModal({
        title: `Remove ${b.dataset.name}?`,
        submitLabel: 'Remove',
        danger: true,
        onSubmit: () => api(`/organizations/${org._id}/members/${b.dataset.remove}`, { method: 'DELETE' }),
      });
      if (ok) {
        toast('Member removed');
        load();
      }
    })
  );

  $('#leave-btn')?.addEventListener('click', async () => {
    const ok = await openModal({
      title: `Leave ${org.name}?`,
      submitLabel: 'Leave',
      danger: true,
      onSubmit: () => api(`/organizations/${org._id}/members/${me._id}`, { method: 'DELETE' }),
    });
    if (ok) {
      toast('You left the organization');
      load();
    }
  });
}

load();
