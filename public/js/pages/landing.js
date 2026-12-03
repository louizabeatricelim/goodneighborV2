// Home page (index.html)
import { api } from '/js/api.js';
import { initPage, getMeta, icon, esc, loading, emptyState, $ } from '/js/ui.js';
import { cardsGrid } from '/js/cards.js';

const user = await initPage();

// Icons in the static hero
$('#sc-ic-search').innerHTML = icon('search');
$('#sc-ic-pin').innerHTML = icon('pin');
$('#hv-check').innerHTML = icon('check', 16);
$('#hv-meta-1').innerHTML = `${icon('calendar', 13)} Sat · 8:00 AM · Divisoria`;
$('#hv-meta-2').innerHTML = `${icon('calendar', 13)} Sun · 7:00 AM · Carmen`;

// Logged in: point the big buttons to the right places
if (user) {
  const cta = $('#cta-primary');
  cta.textContent = 'Go to my dashboard';
  cta.href = '/dashboard.html';
}

// "Popular:" quick searches
['Blood drive', 'Medical mission', 'Dental', 'Health seminar'].forEach((term) => {
  const a = document.createElement('a');
  a.href = `/explore.html?q=${encodeURIComponent(term)}`;
  a.textContent = term;
  $('#suggest').appendChild(a);
});

// How it works
const steps = [
  ['search', 'Find an initiative', 'Search medical missions, blood drives and health talks near you, on a list or a map.'],
  ['check', 'Join in a tap', 'Register in seconds. Hosts approve you, and you get updates right in the app.'],
  ['heart', 'Show up and help', 'Your attendance is recorded, so your volunteer history grows with every initiative.'],
];
$('#steps').innerHTML = steps
  .map(([ic, title, text]) => `<div class="card step"><div class="icon-circle">${icon(ic, 24)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`)
  .join('');

// "Happening soon": the next open initiatives
const featured = $('#featured');
featured.innerHTML = loading();
try {
  const [{ data }, meta] = await Promise.all([api('/initiatives', { query: { limit: 6, availability: 'open' } }), getMeta()]);
  featured.innerHTML = data.length
    ? cardsGrid(data, meta.categories)
    : emptyState('No open initiatives yet', 'Be the first to host one!', '<a class="btn btn-primary" href="/initiative-form.html">Host an initiative</a>', 'heart');
} catch (err) {
  featured.innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
}
