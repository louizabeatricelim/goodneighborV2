// Explore page: search + filters, list or map view. Filters live in the URL so links can be shared.
import { api } from '/js/api.js';
import { initPage, getMeta, esc, icon, loading, emptyState, notice, fmtRange, $ } from '/js/ui.js';
import { cardsGrid, renderPager, placeText } from '/js/cards.js';

await initPage({ active: 'explore' });
const meta = await getMeta();
const form = $('#filters');
const FIELDS = ['q', 'location', 'category', 'price', 'from', 'to', 'sort', 'availability'];

// Fill the category dropdown from the server's list
$('#category').insertAdjacentHTML('beforeend', Object.entries(meta.categories).map(([k, label]) => `<option value="${esc(k)}">${esc(label)}</option>`).join(''));

// State: filters from the URL, plus page / view / "near me"
const url = new URLSearchParams(location.search);
const state = { page: Number(url.get('page')) || 1, view: url.get('view') === 'map' ? 'map' : 'list', near: null };
for (const f of FIELDS) {
  const el = form.elements[f];
  if (!url.has(f)) continue;
  if (el.type === 'checkbox') el.checked = url.get(f) === el.value;
  else el.value = url.get(f);
}

function filters() {
  const out = {};
  for (const f of FIELDS) {
    const el = form.elements[f];
    const v = el.type === 'checkbox' ? (el.checked ? el.value : '') : el.value.trim();
    if (v) out[f] = v;
  }
  if (out.sort === 'soonest') delete out.sort;
  return out;
}

function syncUrl() {
  const q = new URLSearchParams(filters());
  if (state.page > 1) q.set('page', state.page);
  if (state.view === 'map') q.set('view', 'map');
  history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`);
}

/* ---------- Map (Leaflet + OpenStreetMap) ---------- */
let map = null;
let markers = null;
function ensureMap() {
  if (map || !window.L) return map;
  const c = meta.defaultCenter;
  map = L.map('map').setView([c.lat, c.lng], c.zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  markers = L.layerGroup().addTo(map);
  return map;
}

function showOnMap(items) {
  if (!ensureMap()) {
    $('#map').innerHTML = emptyState('The map could not load', 'Check your internet connection. The list view still works.', '', 'map');
    return;
  }
  markers.clearLayers();
  const points = [];
  for (const it of items) {
    if (!it.coordinates) continue;
    const { lat, lng } = it.coordinates;
    points.push([lat, lng]);
    L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 2, fillColor: '#1f8a78', fillOpacity: 1 })
      .bindPopup(`<strong>${esc(it.title)}</strong><br>${esc(fmtRange(it.startAt, it.endAt))}<br>${esc(placeText(it.location))}<br><a href="/initiative.html?id=${esc(it._id)}">View details →</a>`)
      .addTo(markers);
  }
  if (state.near) {
    L.circleMarker([state.near.lat, state.near.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#ff7a59', fillOpacity: 1 }).bindPopup('You are here').addTo(markers);
    points.push([state.near.lat, state.near.lng]);
  }
  if (points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
  setTimeout(() => map.invalidateSize(), 50);
}

/* ---------- Load results ---------- */
let requestId = 0;
async function load() {
  const id = ++requestId;
  syncUrl();
  notice('#notice', '');
  const isMap = state.view === 'map';
  $('#list').hidden = isMap;
  $('#map').hidden = !isMap;
  if (!isMap) $('#list').innerHTML = loading();

  const query = { ...filters(), page: isMap ? 1 : state.page, map: isMap ? 'true' : undefined };
  if (state.near) Object.assign(query, { lat: state.near.lat, lng: state.near.lng, radiusKm: 25 });

  try {
    const { data, meta: pageMeta } = await api('/initiatives', { query });
    if (id !== requestId) return; // a newer search already started
    $('#count').textContent = `${pageMeta.total} initiative${pageMeta.total === 1 ? '' : 's'} found${state.near ? ' within 25 km of you' : ''}`;
    if (isMap) {
      showOnMap(data);
      $('#pager').innerHTML = '';
      const noPin = data.filter((d) => !d.coordinates).length;
      if (noPin) notice('#notice', `${noPin} initiative${noPin === 1 ? ' has' : 's have'} no map pin and only show in the list view.`, 'info');
    } else {
      $('#list').innerHTML = data.length
        ? cardsGrid(data, meta.categories)
        : emptyState('No initiatives match your filters', 'Try a different search or clear the filters.', '<button class="btn btn-secondary" id="empty-reset">Clear filters</button>');
      $('#empty-reset')?.addEventListener('click', reset);
      renderPager('#pager', pageMeta, (p) => {
        state.page = p;
        load();
      });
    }
  } catch (err) {
    if (id !== requestId) return;
    $('#list').innerHTML = '';
    notice('#notice', err.message);
  }
}

/* ---------- Events ---------- */
let typing;
form.addEventListener('input', (e) => {
  clearTimeout(typing);
  // Wait until the user stops typing before searching
  typing = setTimeout(() => {
    state.page = 1;
    load();
  }, e.target.type === 'search' || e.target.name === 'location' ? 400 : 0);
});
form.addEventListener('submit', (e) => e.preventDefault());

function setView(view) {
  state.view = view;
  $('#view-list').classList.toggle('active', view === 'list');
  $('#view-map').classList.toggle('active', view === 'map');
  $('#view-list').setAttribute('aria-pressed', String(view === 'list'));
  $('#view-map').setAttribute('aria-pressed', String(view === 'map'));
  load();
}
$('#view-list').addEventListener('click', () => setView('list'));
$('#view-map').addEventListener('click', () => setView('map'));

function reset() {
  form.reset();
  state.page = 1;
  state.near = null;
  updateNearButton();
  load();
}
$('#reset-btn').addEventListener('click', reset);

function updateNearButton() {
  $('#near-btn').innerHTML = state.near ? `${icon('x', 15)} Stop using my location` : `${icon('pin', 15)} Near me`;
}
$('#near-btn').addEventListener('click', () => {
  if (state.near) {
    state.near = null;
    updateNearButton();
    return load();
  }
  if (!navigator.geolocation) return notice('#notice', 'Your browser cannot share your location.');
  $('#near-btn').disabled = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      $('#near-btn').disabled = false;
      state.near = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      state.page = 1;
      updateNearButton();
      load();
    },
    () => {
      $('#near-btn').disabled = false;
      notice('#notice', 'We could not get your location. Allow location access in your browser, or search by city instead.');
    },
    { timeout: 10000 }
  );
});

updateNearButton();
setView(state.view);
