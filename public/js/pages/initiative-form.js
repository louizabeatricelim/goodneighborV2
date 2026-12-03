// Create / edit an initiative (initiative-form.html, or ?id=... to edit)
import { api } from '/js/api.js';
import {
  initPage, getMeta, esc, icon, notice, toast, showErrors, clearErrors, withLoading, statusBadge, param, $, $$,
} from '/js/ui.js';
import { openModal } from '/js/cards.js';

const user = await initPage({ active: 'host', requireAuth: true });
const meta = await getMeta();
const form = $('#init-form');
const editId = param('id');
const idemKey = (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`).slice(0, 64); // stops double-submits creating twins
let item = null; // the saved initiative (when editing)
let canHost = {};

/* ───────── Philippine time helpers: "2026-12-12" + "07:00" <-> ISO ───────── */
const toISO = (date, time) => (date ? `${date}T${time || '00:00'}:00+08:00` : null);
function fromISO(iso) {
  if (!iso) return ['', ''];
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }); // YYYY-MM-DD
  const time = d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hour12: false });
  return [date, time];
}
const lines = (v) => String(v || '').split('\n').map((s) => s.trim()).filter(Boolean);
const commas = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const val = (id) => $(`#${id}`).value.trim();

/* ───────── Dropdowns ───────── */
$('#category').insertAdjacentHTML('beforeend', Object.entries(meta.categories).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join(''));
try {
  const [{ data: me }, { data: stats }] = await Promise.all([api('/users/me'), api('/initiatives/mine/stats')]);
  canHost = stats.canHost;
  const orgs = me.organizations.filter((o) => ['owner', 'admin'].includes(o.role));
  $('#organization').insertAdjacentHTML('beforeend', orgs.map((o) => `<option value="${esc(o._id)}">${esc(o.name)}</option>`).join(''));
} catch {
  /* dropdown extras are optional */
}

function updateCategoryHint() {
  const cat = $('#category').value;
  const rule = meta.hostingRules[cat];
  const blocked = cat && rule?.requires?.length && canHost[cat] === false && user.role !== 'admin';
  $('#category-hint').innerHTML = blocked ? `<span class="bad">${esc(rule.message)}</span> <a href="/profile.html#verification">Get verified →</a>` : '';
}

/* ───────── Image uploads (cover photo, payment QR) ───────── */
const uploads = { cover: null, qr: null };
function uploadBox(kind, boxId, inputId, label) {
  const box = $(boxId);
  const input = $(inputId);
  const render = () => {
    box.innerHTML = uploads[kind]
      ? `<div class="upload-box" role="button" tabindex="0"><img src="/api/files/public/${esc(uploads[kind])}" alt=""><span class="row"><span class="btn btn-secondary btn-sm">Change</span><button type="button" class="btn btn-ghost btn-sm" data-remove>Remove</button></span></div>`
      : `<div class="upload-box" role="button" tabindex="0">${icon('upload', 26)}<strong>${esc(label)}</strong><span class="text-sm">JPG, PNG or WEBP · up to ${meta.uploads.maxImageMB} MB</span></div>`;
    const area = box.querySelector('.upload-box');
    area.addEventListener('click', (e) => {
      if (e.target.closest('[data-remove]')) {
        uploads[kind] = null;
        render();
        updateReadiness();
        return;
      }
      input.click();
    });
    area.addEventListener('keydown', (e) => e.key === 'Enter' && input.click());
  };
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (file.size > meta.uploads.maxImageMB * 1048576) return toast(`That image is over ${meta.uploads.maxImageMB} MB`, 'error');
    box.innerHTML = '<div class="upload-box"><div class="spinner" style="margin:0"></div>Uploading…</div>';
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('purpose', kind === 'qr' ? 'qr' : 'cover');
      const { data } = await api('/files/images', { method: 'POST', form: fd });
      uploads[kind] = data.fileId;
    } catch (err) {
      toast(err.message, 'error');
    }
    render();
  });
  return render;
}
const renderCover = uploadBox('cover', '#cover-box', '#cover-input', 'Add a cover photo');
const renderQr = uploadBox('qr', '#qr-box', '#qr-input', 'Upload your GCash / QR Ph code');

/* ───────── Map pin + address lookup (Leaflet + Nominatim / OpenStreetMap) ───────── */
let map = null;
let marker = null;
const NOMINATIM = 'https://nominatim.openstreetmap.org';

function setPin(lat, lng, { lookup = true, zoom = true } = {}) {
  $('#lat').value = Number(lat).toFixed(6);
  $('#lng').value = Number(lng).toFixed(6);
  if (map) {
    if (!marker) {
      marker = L.marker([lat, lng], { draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        setPin(p.lat, p.lng, { zoom: false });
      });
    } else marker.setLatLng([lat, lng]);
    if (zoom) map.setView([lat, lng], Math.max(map.getZoom(), 16));
  }
  if (lookup) reverseLookup(lat, lng);
  updateReadiness();
}

function fillAddress(place) {
  const a = place.address || {};
  const name = place.name || a.amenity || a.building || a.school || a.hospital || '';
  const street = [a.house_number, a.road, a.neighbourhood || a.quarter, a.suburb || a.village].filter(Boolean).join(', ');
  // Only fill empty boxes, so we never overwrite what the host typed
  const fill = (id, v) => {
    if (v && !$(id).value.trim()) $(id).value = v;
  };
  fill('#loc-name', name);
  fill('#loc-address', street || place.display_name?.split(',').slice(0, 3).join(','));
  fill('#loc-city', a.city || a.town || a.municipality || a.village);
  fill('#loc-province', a.province || a.county || a.state);
  updateReadiness();
}

let lookupTimer;
function reverseLookup(lat, lng) {
  clearTimeout(lookupTimer);
  $('#pin-status').textContent = 'Pin set. Looking up the address…';
  lookupTimer = setTimeout(async () => {
    try {
      const res = await fetch(`${NOMINATIM}/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`, { headers: { 'Accept-Language': 'en' } });
      const place = await res.json();
      fillAddress(place);
      $('#pin-status').textContent = 'Pin set. Check the address below and edit it if needed.';
    } catch {
      $('#pin-status').textContent = 'Pin set. We could not look up the address, so please type it below.';
    }
  }, 700); // wait a bit (Nominatim asks for max 1 request per second)
}

function initMap() {
  if (!window.L) {
    $('#picker').hidden = true;
    $('#pin-status').textContent = 'The map could not load. You can still type the address below.';
    return;
  }
  const c = meta.defaultCenter;
  map = L.map('picker').setView([c.lat, c.lng], c.zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  // Leaflet's default pin images come from unpkg
  L.Icon.Default.imagePath = 'https://unpkg.com/leaflet@1.9.4/dist/images/';
  map.on('click', (e) => setPin(e.latlng.lat, e.latlng.lng));
}

async function searchPlace() {
  const q = val('place-q');
  const list = $('#place-results');
  if (q.length < 3) return;
  list.hidden = false;
  list.innerHTML = '<li class="muted text-sm" style="padding:8px">Searching…</li>';
  try {
    const res = await fetch(`${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=ph&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'en' } });
    const places = await res.json();
    list.innerHTML = places.length
      ? places.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p.display_name)}</button></li>`).join('')
      : '<li class="muted text-sm" style="padding:8px">No places found. Try a nearby landmark, or tap the map.</li>';
    $$('button[data-i]', list).forEach((b) =>
      b.addEventListener('click', () => {
        const p = places[Number(b.dataset.i)];
        list.hidden = true;
        setPin(p.lat, p.lon, { lookup: false });
        fillAddress(p);
        $('#pin-status').textContent = 'Pin set. Check the address below and edit it if needed.';
      })
    );
  } catch {
    list.innerHTML = '<li class="muted text-sm" style="padding:8px">Search is unavailable right now. Tap the map instead.</li>';
  }
}
$('#place-btn').addEventListener('click', searchPlace);
$('#place-q').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    searchPlace();
  }
});
$('#geo-btn').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('Your browser cannot share your location', 'error');
  navigator.geolocation.getCurrentPosition(
    (p) => setPin(p.coords.latitude, p.coords.longitude),
    () => toast('Could not get your location. Allow location access, or tap the map.', 'error'),
    { timeout: 10000 }
  );
});
// Typing coordinates by hand moves the pin too
['#lat', '#lng'].forEach((id) =>
  $(id).addEventListener('change', () => {
    const lat = Number(val('lat'));
    const lng = Number(val('lng'));
    if (val('lat') && val('lng') && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) setPin(lat, lng, { lookup: false });
  })
);

/* ───────── Free / paid ───────── */
const isPaid = () => form.elements.isPaid.value === 'true';
function togglePaid() {
  $('#paid-fields').hidden = !isPaid();
}
$$('input[name=isPaid]').forEach((r) => r.addEventListener('change', () => {
  togglePaid();
  updateReadiness();
}));

/* ───────── Build the request body from the form ───────── */
function buildBody() {
  const lat = val('lat');
  const lng = val('lng');
  return {
    title: val('title'),
    category: val('category') || null,
    organization: val('organization') || null,
    description: $('#description').value.trim(),
    coverImage: uploads.cover,
    startAt: toISO(val('startDate'), val('startTime')),
    endAt: toISO(val('endDate'), val('endTime')),
    registrationDeadline: toISO(val('deadlineDate'), val('deadlineTime') || '23:59'),
    location: { name: val('loc-name'), address: val('loc-address'), city: val('loc-city'), province: val('loc-province') },
    lat: lat || null,
    lng: lng || null,
    capacity: val('capacity') || null,
    requiresApproval: $('#requiresApproval').checked,
    requirements: lines($('#requirements').value),
    requiredSkills: commas(val('requiredSkills')),
    eligibility: val('eligibility'),
    registrationInstructions: $('#registrationInstructions').value.trim(),
    checklist: lines($('#checklist').value),
    reminders: lines($('#reminders').value),
    payment: {
      isPaid: isPaid(),
      fee: isPaid() ? val('fee') : undefined,
      gcashName: val('gcashName'),
      gcashNumber: val('gcashNumber'),
      qrImage: uploads.qr,
      bankInstructions: $('#bankInstructions').value.trim(),
      instructions: $('#payInstructions').value.trim(),
    },
    contact: { name: val('contactName'), phone: val('contactPhone'), email: val('contactEmail') },
  };
}

/* ───────── Live "Publishing checklist" (same rules as the server) ───────── */
function problems() {
  const b = buildBody();
  const p = [];
  if (b.title.length < 3) p.push('Title (at least 3 characters)');
  if (!b.category) p.push('Category');
  if (b.description.length < 30) p.push('Description (at least 30 characters)');
  if (!b.startAt) p.push('Start date and time');
  else if (new Date(b.startAt) <= new Date() && (!item || item.status === 'draft')) p.push('Start date must be in the future');
  if (!b.endAt) p.push('End date and time');
  else if (b.startAt && new Date(b.endAt) <= new Date(b.startAt)) p.push('End must be after the start');
  if (b.registrationDeadline && b.startAt && new Date(b.registrationDeadline) > new Date(b.startAt)) p.push('Deadline must be on or before the start');
  if (!b.location.name) p.push('Venue name');
  if (!b.location.address) p.push('Complete address');
  if (!(Number(b.capacity) >= 1)) p.push('Maximum volunteers');
  if (b.payment.isPaid) {
    if (!(Number(b.payment.fee) > 0)) p.push('Registration fee');
    if (!(b.payment.gcashNumber || b.payment.qrImage || b.payment.bankInstructions || b.payment.instructions)) p.push('At least one way to pay');
  }
  if (b.category && canHost[b.category] === false && user.role !== 'admin') p.push('Verification needed for this category');
  return p;
}
function updateReadiness() {
  const p = problems();
  $('#readiness').innerHTML = p.length
    ? `<li class="muted">Still needed before publishing:</li>${p.map((x) => `<li><span class="bad">${icon('x', 16)}</span>${esc(x)}</li>`).join('')}`
    : `<li><span class="ok">${icon('check', 16)}</span><strong>Ready to publish!</strong></li>`;
  $('#desc-count').textContent = $('#description').value.length;
}
form.addEventListener('input', updateReadiness);
$('#category').addEventListener('change', updateCategoryHint);

/* ───────── Save / publish ───────── */
async function save({ publish }) {
  notice('#banners', '');
  clearErrors(form);
  const body = buildBody();
  if (!body.title) return showErrors(form, { title: 'Title is required' });
  try {
    if (!item) {
      const { data } = await api('/initiatives', { method: 'POST', body: { ...body, publish }, headers: { 'Idempotency-Key': idemKey } });
      item = data;
    } else {
      ({ data: item } = await api(`/initiatives/${item._id}`, { method: 'PATCH', body }));
      if (publish && item.status === 'draft') ({ data: item } = await api(`/initiatives/${item._id}/publish`, { method: 'POST' }));
    }
    if (item.status === 'published') {
      toast(publish ? 'Published! Volunteers can now find it.' : 'Changes saved');
      location.href = `/initiative.html?id=${item._id}`;
    } else {
      toast('Draft saved');
      history.replaceState(null, '', `?id=${item._id}`);
      renderHeaderBits();
    }
  } catch (err) {
    notice('#banners', err.message);
    showErrors(form, err.details);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function renderHeaderBits() {
  const published = item?.status === 'published';
  $('#page-title').textContent = item ? (published ? 'Edit initiative' : 'Edit draft') : 'Create an initiative';
  $('#page-sub').textContent = published ? 'Volunteers are notified if you change the schedule or location.' : 'Save as a draft anytime. Publish when everything is ready.';
  $('#status-badge').innerHTML = item ? statusBadge(item.displayStatus) : '';
  $('#actions').innerHTML = published
    ? `<a class="btn btn-ghost" href="/initiative.html?id=${esc(item._id)}">Cancel</a><button type="button" class="btn btn-primary" id="publish-btn">Save changes</button>`
    : `<button type="button" class="btn btn-secondary" id="draft-btn">Save draft</button><button type="button" class="btn btn-primary" id="publish-btn">Publish</button>`;
  $('#draft-btn')?.addEventListener('click', (e) => withLoading(e.currentTarget, () => save({ publish: false })));
  // Published: the button just saves. Draft/new: it publishes.
  $('#publish-btn').addEventListener('click', (e) => withLoading(e.currentTarget, () => save({ publish: !published })));
  if (item?.slotsTaken) $('#capacity-hint').textContent = `At least ${item.slotsTaken} (slots already taken)`;
}
form.addEventListener('submit', (e) => e.preventDefault());

/* ───────── Editing: fill the form with the saved initiative ───────── */
async function loadForEdit() {
  try {
    ({ data: item } = await api(`/initiatives/${encodeURIComponent(editId)}`));
  } catch (err) {
    notice('#banners', err.message);
    form.hidden = true;
    return;
  }
  if (!item.viewer?.isHost && !item.viewer?.isAdmin) {
    notice('#banners', 'Only the host of this initiative can edit it.');
    form.hidden = true;
    return;
  }
  if (['cancelled', 'completed'].includes(item.displayStatus)) notice('#banners', `This initiative is ${item.displayStatus} and can no longer be edited.`, 'warn');
  if (item.displayStatus === 'ongoing') notice('#banners', 'This initiative is in progress. Schedule, location, capacity, category and payment can no longer change.', 'warn');

  const set = (id, v) => {
    $(`#${id}`).value = v ?? '';
  };
  set('title', item.title);
  set('category', item.category);
  set('organization', item.organization?._id);
  set('description', item.description);
  [['startDate', 'startTime', item.startAt], ['endDate', 'endTime', item.endAt], ['deadlineDate', 'deadlineTime', item.registrationDeadline]].forEach(([d, t, iso]) => {
    const [date, time] = fromISO(iso);
    set(d, date);
    set(t, time);
  });
  set('loc-name', item.location?.name);
  set('loc-address', item.location?.address);
  set('loc-city', item.location?.city);
  set('loc-province', item.location?.province);
  set('capacity', item.capacity);
  $('#requiresApproval').checked = item.requiresApproval !== false;
  set('requirements', (item.requirements || []).join('\n'));
  set('requiredSkills', (item.requiredSkills || []).join(', '));
  set('eligibility', item.eligibility);
  set('registrationInstructions', item.registrationInstructions);
  set('checklist', (item.checklist || []).join('\n'));
  set('reminders', (item.reminders || []).join('\n'));
  const pay = item.payment || {};
  form.elements.isPaid.value = pay.isPaid ? 'true' : 'false';
  set('fee', pay.fee);
  set('gcashName', pay.gcashName);
  set('gcashNumber', pay.gcashNumber);
  set('bankInstructions', pay.bankInstructions);
  set('payInstructions', pay.instructions);
  set('contactName', item.contact?.name);
  set('contactPhone', item.contact?.phone);
  set('contactEmail', item.contact?.email);
  uploads.cover = item.coverImage || null;
  uploads.qr = pay.qrImage || null;
  if (item.coordinates) setPin(item.coordinates.lat, item.coordinates.lng, { lookup: false });
}

/* ───────── AI planning assistant (optional) ───────── */
$('#ai-icon').innerHTML = icon('sparkles', 20);
if (!meta.features.ai) {
  $('#ai-btn').disabled = true;
  $('#ai-status').textContent = 'The AI assistant is turned off on this server (no GEMINI_API_KEY). You can fill in the form yourself.';
}
$('#ai-btn').addEventListener('click', async () => {
  const catOptions = Object.entries(meta.categories).map(([k, l]) => `<option value="${esc(k)}" ${k === val('category') ? 'selected' : ''}>${esc(l)}</option>`).join('');
  let result = null;
  await openModal({
    title: 'AI planning assistant',
    intro: 'Tell us your idea. You\'ll review everything before anything is added to the form.',
    fields: `<div class="field"><label for="ai-cat">Category</label><select class="select" id="ai-cat" name="category">${catOptions}</select></div>
      <div class="field"><label for="ai-goal">What do you want to do? <span class="req">*</span></label><textarea class="textarea" id="ai-goal" name="goal" rows="3" minlength="10" maxlength="1000" placeholder="e.g. Free blood pressure and sugar checks for seniors in Barangay Carmen">${esc($('#description').value.slice(0, 1000))}</textarea></div>
      <div class="form-grid" style="margin-top:0">
        <div class="field"><label for="ai-vol">Volunteers needed</label><input class="input" id="ai-vol" name="expectedVolunteers" type="number" min="1" value="${esc(val('capacity'))}"></div>
        <div class="field"><label for="ai-dur">Duration</label><input class="input" id="ai-dur" name="duration" maxlength="100" placeholder="e.g. Half day"></div>
      </div>`,
    submitLabel: 'Get suggestions',
    onSubmit: async (v) => {
      const body = { category: v.category, goal: v.goal, title: val('title') || undefined, location: val('loc-city') || undefined, expectedVolunteers: v.expectedVolunteers || undefined, duration: v.duration || undefined };
      ({ data: result } = await api('/ai/plan', { method: 'POST', body }));
    },
  });
  if (!result) return;
  const s = result.suggestions;
  const block = (title, arr) => (arr?.length ? `<strong>${esc(title)}</strong><ul class="list text-sm">${arr.map((x) => `<li>• ${esc(x)}</li>`).join('')}</ul>` : '');
  const use = await openModal({
    title: 'Suggestions',
    intro: esc(result.notice),
    fields: `<div class="stack-sm" style="max-height:50vh;overflow:auto">
      ${s.suggestedTitle ? `<strong>Title</strong><p class="mb-0">${esc(s.suggestedTitle)}</p>` : ''}
      ${s.description ? `<strong>Description</strong><p class="prose mb-0 text-sm">${esc(s.description)}</p>` : ''}
      ${block('Requirements', s.requirements)}${block('Preparation checklist', s.preparationChecklist)}${block('Safety reminders', s.safetyReminders)}
    </div>`,
    submitLabel: 'Use these in my form',
  });
  if (!use) return;
  if (s.suggestedTitle && !val('title')) $('#title').value = s.suggestedTitle;
  if (s.description) $('#description').value = s.description;
  if (s.requirements?.length) $('#requirements').value = s.requirements.join('\n');
  if (s.preparationChecklist?.length) $('#checklist').value = s.preparationChecklist.join('\n');
  if (s.safetyReminders?.length) $('#reminders').value = [...lines($('#reminders').value), ...s.safetyReminders].join('\n');
  updateReadiness();
  toast('Suggestions added. Review and edit them before publishing.');
});

/* ───────── Start ───────── */
initMap();
if (editId) await loadForEdit();
togglePaid();
renderCover();
renderQr();
renderHeaderBits();
updateCategoryHint();
updateReadiness();
