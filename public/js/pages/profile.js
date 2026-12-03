// My profile: personal info, photo, professional verification, password, my organizations
import { api, session } from '/js/api.js';
import {
  initPage, getMeta, esc, icon, avatar, notice, toast, showErrors, clearErrors, withLoading, fmtDate, $,
} from '/js/ui.js';

let user = await initPage({ requireAuth: true });
const meta = await getMeta();
const form = $('#profile-form');
let avatarId = user.avatar || null;

/* ───────── Personal information ───────── */
function fillForm() {
  const set = (id, v) => {
    $(`#${id}`).value = v ?? '';
  };
  set('fullName', user.fullName);
  set('email', user.email);
  set('phone', user.phone);
  set('city', user.city);
  set('bio', user.bio);
  set('interests', (user.interests || []).join(', '));
  set('skills', (user.skills || []).join(', '));
  set('experience', user.experience);
  $('#emailNotifications').checked = user.emailNotifications !== false;
  $('#public-link').href = `/user.html?id=${user._id}`;
}

function renderAvatar() {
  $('#avatar-box').innerHTML = avatar({ ...user, avatar: avatarId }, 'lg');
  $('#avatar-remove').hidden = !avatarId;
}

async function renderSide() {
  let stats = { attended: 0, hosted: 0 };
  try {
    ({ data: { stats } } = await api(`/users/${user._id}`));
  } catch {
    /* public profile is optional here */
  }
  const v = user.verification || {};
  $('#side-card').innerHTML = `<div class="stack-sm" style="align-items:center">
    ${avatar(user, 'lg')}
    <h2 class="mb-0">${esc(user.fullName)}</h2>
    ${user.city ? `<span class="muted text-sm">${icon('pin', 14)} ${esc(user.city)}</span>` : ''}
    ${v.status === 'verified' ? `<span class="badge badge-green">${icon('verified', 14)} Verified ${esc(v.profession || '')}</span>` : ''}
    <div class="row" style="justify-content:center;gap:28px;margin-top:8px">
      <div class="stat" style="padding:0"><strong>${stats.attended}</strong><span>attended</span></div>
      <div class="stat stat-coral" style="padding:0"><strong>${stats.hosted}</strong><span>hosted</span></div>
    </div></div>`;
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  clearErrors(form);
  const v = Object.fromEntries(new FormData(form));
  const body = {
    fullName: v.fullName,
    phone: v.phone,
    city: v.city,
    bio: v.bio,
    interests: v.interests.split(',').map((s) => s.trim()).filter(Boolean),
    skills: v.skills.split(',').map((s) => s.trim()).filter(Boolean),
    experience: v.experience,
    emailNotifications: $('#emailNotifications').checked,
    avatar: avatarId,
  };
  withLoading(form.querySelector('[type=submit]'), async () => {
    try {
      ({ data: { user } } = await api('/users/me', { method: 'PATCH', body }));
      session.save({ user });
      toast('Profile saved');
      renderSide();
    } catch (err) {
      toast(err.message, 'error');
      showErrors(form, err.details);
    }
  });
});

/* ───────── Profile photo ───────── */
$('#avatar-btn').addEventListener('click', () => $('#avatar-input').click());
$('#avatar-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > meta.uploads.maxImageMB * 1048576) return toast(`Photo must be under ${meta.uploads.maxImageMB} MB`, 'error');
  await withLoading($('#avatar-btn'), async () => {
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('purpose', 'avatar');
      const { data } = await api('/files/images', { method: 'POST', form: fd });
      avatarId = data.fileId;
      ({ data: { user } } = await api('/users/me', { method: 'PATCH', body: { avatar: avatarId } }));
      session.save({ user });
      renderAvatar();
      renderSide();
      toast('Photo updated');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
});
$('#avatar-remove').addEventListener('click', async () => {
  try {
    ({ data: { user } } = await api('/users/me', { method: 'PATCH', body: { avatar: null } }));
    avatarId = null;
    session.save({ user });
    renderAvatar();
    renderSide();
  } catch (err) {
    toast(err.message, 'error');
  }
});

/* ───────── Professional verification ───────── */
const VER_BADGE = { not_submitted: ['Not verified', 'gray'], pending: ['Under review', 'amber'], verified: ['Verified', 'green'], rejected: ['Not approved', 'red'] };

async function renderVerification() {
  if (user.role === 'admin') {
    $('#verification').hidden = true;
    return;
  }
  const { data } = await api('/verifications/me');
  const cur = data.current || { status: 'not_submitted' };
  const [label, color] = VER_BADGE[cur.status] || VER_BADGE.not_submitted;
  $('#ver-badge').innerHTML = `<span class="badge badge-${color}">${label}</span>`;
  const pending = data.requests.find((r) => r.status === 'pending');
  const lastRejected = data.requests.find((r) => r.status === 'rejected');
  const locked = Object.entries(meta.hostingRules).filter(([, r]) => r.requires?.length).map(([k]) => meta.categories[k]).join(', ');

  const history = data.requests.length
    ? `<details class="mt-2"><summary class="text-sm" style="cursor:pointer">Request history (${data.requests.length})</summary><ul class="list mt-2 text-sm">${data.requests.map((r) => `<li>• ${esc(fmtDate(r.createdAt))}: ${esc(r.profession)} (${esc(r.professionalType)}) · <strong>${esc(r.status)}</strong>${r.rejectionReason ? ` · ${esc(r.rejectionReason)}` : ''}</li>`).join('')}</ul></details>`
    : '';

  if (cur.status === 'verified') {
    $('#ver-body').innerHTML = `<p class="mb-0">You are a verified <strong>${esc(cur.profession)}</strong> (${cur.type === 'student' ? 'health student' : 'licensed professional'}). A badge shows next to your name, and you can host ${esc(locked)}.</p>${history}`;
    return;
  }
  if (pending) {
    $('#ver-body').innerHTML = `<div class="notice notice-info mb-0">Your request as <strong>${esc(pending.profession)}</strong> was sent on ${esc(fmtDate(pending.createdAt))}. An administrator will review it soon.</div>${history}`;
    return;
  }
  $('#ver-body').innerHTML = `
    <p class="text-sm">Verified health professionals and students get a badge and can host <strong>${esc(locked)}</strong>. Your PRC number and documents are only seen by administrators.</p>
    ${lastRejected ? `<div class="notice notice-error">Your last request was not approved${lastRejected.rejectionReason ? `: ${esc(lastRejected.rejectionReason)}` : '.'} You can apply again.</div>` : ''}
    <form id="ver-form" class="stack-sm" novalidate>
      <div class="radio-cards">
        <label class="radio-card"><input type="radio" name="professionalType" value="licensed" checked><strong>Licensed professional</strong><span class="text-sm muted">Doctor, nurse, dentist, midwife… (PRC)</span></label>
        <label class="radio-card"><input type="radio" name="professionalType" value="student"><strong>Health student</strong><span class="text-sm muted">Nursing, medicine, pharmacy…</span></label>
      </div>
      <div class="form-grid">
        <div class="field"><label for="v-prof" id="v-prof-label">Profession <span class="req">*</span></label><input class="input" id="v-prof" name="profession" maxlength="100" placeholder="e.g. Registered Nurse"></div>
        <div class="field" data-for="licensed"><label for="v-prc">PRC license number <span class="req">*</span></label><input class="input" id="v-prc" name="prcLicenseNumber" maxlength="20"></div>
        <div class="field" data-for="licensed"><label for="v-exp">License expiry date</label><input class="input" type="date" id="v-exp" name="licenseExpiry"></div>
        <div class="field" data-for="student" hidden><label for="v-school">School <span class="req">*</span></label><input class="input" id="v-school" name="school" maxlength="150"></div>
        <div class="field" data-for="student" hidden><label for="v-year">Year level</label><input class="input" id="v-year" name="yearLevel" maxlength="50" placeholder="e.g. 3rd year"></div>
        <div class="field span-2"><label for="v-docs" id="v-docs-label">Photo of your PRC ID or certificate <span class="req">*</span></label><input class="input" type="file" id="v-docs" name="documents" accept="image/jpeg,image/png,image/webp,application/pdf" multiple><span class="hint">Up to 3 files · JPG, PNG, WEBP or PDF · max ${meta.uploads.maxDocMB} MB each</span></div>
        <div class="field span-2"><label for="v-notes">Notes for the reviewer</label><textarea class="textarea" id="v-notes" name="notes" rows="2" maxlength="1000"></textarea></div>
      </div>
      <div id="ver-notice"></div>
      <div class="form-actions" style="margin-top:0"><button class="btn btn-primary" type="submit">Submit for verification</button></div>
    </form>${history}`;

  const vf = $('#ver-form');
  const switchType = () => {
    const t = vf.elements.professionalType.value;
    vf.querySelectorAll('[data-for]').forEach((el) => {
      el.hidden = el.dataset.for !== t;
    });
    $('#v-prof-label').innerHTML = `${t === 'student' ? 'Program / course' : 'Profession'} <span class="req">*</span>`;
    $('#v-prof').placeholder = t === 'student' ? 'e.g. BS Nursing' : 'e.g. Registered Nurse';
    $('#v-docs-label').innerHTML = `${t === 'student' ? 'Photo of your school ID or certificate of enrolment' : 'Photo of your PRC ID or certificate'} <span class="req">*</span>`;
  };
  vf.querySelectorAll('input[name=professionalType]').forEach((r) => r.addEventListener('change', switchType));

  vf.addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors(vf);
    notice('#ver-notice', '');
    const t = vf.elements.professionalType.value;
    const fd = new FormData();
    for (const name of ['professionalType', 'profession', 'notes', ...(t === 'licensed' ? ['prcLicenseNumber', 'licenseExpiry'] : ['school', 'yearLevel'])]) {
      const v = vf.elements[name]?.value?.trim();
      if (v) fd.append(name, v);
    }
    const files = [...$('#v-docs').files];
    if (files.length > 3) return notice('#ver-notice', 'Upload at most 3 files.');
    files.forEach((f) => fd.append('documents', f));
    withLoading(vf.querySelector('[type=submit]'), async () => {
      try {
        await api('/verifications', { method: 'POST', form: fd });
        toast('Verification request sent!');
        ({ data: { user } } = await api('/auth/me'));
        renderVerification();
      } catch (err) {
        notice('#ver-notice', err.message);
        showErrors(vf, err.details);
      }
    });
  });
}

/* ───────── Change password ───────── */
$('#pw-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const pf = e.currentTarget;
  clearErrors(pf);
  const body = Object.fromEntries(new FormData(pf));
  if (body.newPassword !== body.confirmPassword) return showErrors(pf, { confirmPassword: 'Passwords do not match' });
  withLoading(pf.querySelector('[type=submit]'), async () => {
    try {
      const { data } = await api('/users/me/password', { method: 'POST', body });
      session.save({ token: data.token }); // stay logged in here; other devices are logged out
      pf.reset();
      toast('Password updated. Other devices were logged out.');
    } catch (err) {
      toast(err.message, 'error');
      showErrors(pf, err.details);
    }
  });
});

/* ───────── My organizations ───────── */
async function renderOrgs() {
  const { data } = await api('/users/me');
  $('#orgs').innerHTML = data.organizations.length
    ? `<div class="list-rows">${data.organizations.map((o) => `<a href="/organization.html?id=${esc(o._id)}"><div style="flex:1;min-width:0"><strong class="text-sm">${esc(o.name)}</strong><div class="text-xs muted">${esc(o.role)}</div></div>${o.verificationStatus === 'verified' ? '<span class="badge badge-green">Verified</span>' : ''}</a>`).join('')}</div>`
    : '<div class="card-body text-sm muted">You are not in any organization. <a href="/organizations.html">Browse or create one</a>.</div>';
}

fillForm();
renderAvatar();
renderSide();
renderVerification().catch((err) => {
  $('#ver-body').innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
});
renderOrgs().catch(() => {});
if (location.hash === '#verification') $('#verification').scrollIntoView();
