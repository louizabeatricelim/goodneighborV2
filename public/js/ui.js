/**
 * Shared helpers for every page: header, footer, icons, messages, form errors, dates.
 * Every page script starts with:  await initPage({ active: 'explore' });
 */
import { api, session } from '/js/api.js';

/* ───────────── Safety: always escape text before putting it in HTML ───────────── */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const param = (name) => new URLSearchParams(location.search).get(name);

/* ───────────── Icons (inline SVG, no icon library needed) ───────────── */
const PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.6 3.5 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  home: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  building: '<path d="M4 21V5l8-2v18M12 21h8V9l-8-2"/><path d="M8 8v.01M8 12v.01M8 16v.01M16 12v.01M16 16v.01"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  peso: '<path d="M7 20V4h6a4 4 0 0 1 0 8H7M4 8h16M4 11h16"/>',
  sparkles: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  chat: '<path d="M4 5h16v11H8l-4 4z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  map: '<path d="m9 4-6 3v13l6-3 6 3 6-3V4l-6 3z"/><path d="M9 4v13M15 7v13"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  verified: '<path d="M12 2.5 14.6 5l3.5-.4.6 3.5 3 1.9-1.6 3.1 1.6 3.1-3 1.9-.6 3.5-3.5-.4L12 21.5 9.4 19l-3.5.4-.6-3.5-3-1.9L3.9 11 2.3 8l3-1.9.6-3.5 3.5.4z" fill="currentColor" stroke="none"/><path d="m8.5 12 2.5 2.5 4.5-5" stroke="#fff"/>',
};

export function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
}

const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1f8a78"/><path d="M16 6 6 14v12h20V14L16 6z" fill="#fff"/><path d="M16 23.5s-4.5-2.7-4.5-5.4a2.4 2.4 0 0 1 4.5-1.2 2.4 2.4 0 0 1 4.5 1.2c0 2.7-4.5 5.4-4.5 5.4z" fill="#ff7a59"/></svg>`;

/* ───────────── Avatars ───────────── */
export function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}
export function avatar(user, size = '') {
  const cls = `avatar ${size ? `avatar-${size}` : ''}`;
  if (user?.avatar) return `<img class="${cls}" src="/api/files/public/${esc(user.avatar)}" alt="">`;
  return `<span class="${cls}" aria-hidden="true">${esc(initials(user?.fullName))}</span>`;
}
export const verifiedTick = (u) => (u?.verified || u?.verification?.status === 'verified' ? `<span class="verified" title="Verified ${esc(u.profession || u.verification?.profession || 'professional')}">${icon('verified', 16)}</span>` : '');

/* ───────────── Header & footer ───────────── */
function headerHTML(user, active) {
  const link = (href, label, key) => `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`;
  const links = [link('/explore.html', 'Explore', 'explore')];
  if (user) {
    links.push(link('/dashboard.html', 'Dashboard', 'dashboard'), link('/host.html', 'Host', 'host'));
    if (user.role === 'admin') links.push(link('/admin.html', 'Admin', 'admin'));
  }
  links.push(link('/organizations.html', 'Organizations', 'organizations'));

  const right = user
    ? `<a href="/notifications.html" class="icon-btn" aria-label="Notifications">${icon('bell', 20)}<span class="bell-count" id="bell-count" hidden></span></a>
       <details class="menu">
         <summary aria-label="Account menu">${avatar(user, 'sm')}</summary>
         <div class="menu-panel">
           <div class="menu-head"><strong>${esc(user.fullName)}</strong><small>${esc(user.email)}</small></div>
           <a href="/profile.html">${icon('user')} My profile</a>
           <a href="/history.html">${icon('history')} My history</a>
           <a href="/initiative-form.html">${icon('plus')} Host an initiative</a>
           ${user.role === 'admin' ? `<a href="/admin.html">${icon('shield')} Admin</a>` : ''}
           <div class="menu-sep"></div>
           <button type="button" id="logout-btn">${icon('logout')} Log out</button>
         </div>
       </details>`
    : `<a href="/login.html" class="btn btn-ghost btn-sm">Log in</a><a href="/register.html" class="btn btn-primary btn-sm">Sign up</a>`;

  return `<div class="container nav">
    <a href="/" class="brand">${LOGO}<span>GoodNeighbor</span></a>
    <nav class="nav-links" id="nav-links" aria-label="Main">${links.join('')}</nav>
    <div class="nav-right">${right}
      <button type="button" class="icon-btn nav-toggle" id="nav-toggle" aria-label="Menu" aria-expanded="false" style="border:0;background:none">${icon('menu', 22)}</button>
    </div>
  </div>`;
}

function renderHeader(user, active) {
  const el = $('#site-header');
  if (!el) return;
  el.innerHTML = headerHTML(user, active);
  $('#logout-btn')?.addEventListener('click', () => {
    session.clear();
    location.href = '/';
  });
  $('#nav-toggle')?.addEventListener('click', (e) => {
    const open = $('#nav-links').classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });
  // Close the account menu when clicking elsewhere
  document.addEventListener('click', (e) => {
    const menu = $('.menu', el);
    if (menu?.open && !menu.contains(e.target)) menu.open = false;
  });
}

function renderFooter() {
  const el = $('#site-footer');
  if (!el) return;
  el.className = 'site-footer';
  el.innerHTML = `<div class="container footer-grid">
    <div class="stack-sm"><a href="/" class="brand">${LOGO}<span>GoodNeighbor</span></a><span>Healthcare volunteering in Northern Mindanao. Tabang ta!</span></div>
    <div class="stack-sm"><a href="/explore.html">Explore initiatives</a><a href="/initiative-form.html">Host an initiative</a><a href="/organizations.html">Organizations</a></div>
    <div class="stack-sm"><span>ITCC 14 · Xavier University – Ateneo de Cagayan</span><span>Your data is handled under the Data Privacy Act of 2012.</span></div>
  </div>`;
}

async function refreshUnread() {
  try {
    const { data } = await api('/notifications/unread-count');
    const badge = $('#bell-count');
    if (badge && data.unread > 0) {
      badge.textContent = data.unread > 99 ? '99+' : data.unread;
      badge.hidden = false;
    }
  } catch {
    /* not important */
  }
}

/**
 * Call at the top of every page.
 *   active:      which nav link to highlight
 *   requireAuth: send guests to the login page
 *   adminOnly:   send non-admins away
 * Returns the logged-in user (fresh from the server) or null.
 */
export async function initPage({ active = '', requireAuth = false, adminOnly = false } = {}) {
  if ((requireAuth || adminOnly) && !session.isLoggedIn) {
    location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`);
    return new Promise(() => {}); // stop the page script here while redirecting
  }

  renderHeader(session.user, active); // fast first paint from the saved user
  renderFooter();

  let user = null;
  if (session.isLoggedIn) {
    try {
      const { data } = await api('/auth/me');
      user = data.user;
      session.save({ user });
      renderHeader(user, active);
      refreshUnread();
    } catch {
      // Token no longer valid (api() already cleared it)
      renderHeader(null, active);
      if (requireAuth || adminOnly) {
        location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`);
        return new Promise(() => {});
      }
    }
  }

  if (adminOnly && user?.role !== 'admin') {
    location.replace('/dashboard.html');
    return new Promise(() => {});
  }
  return user;
}

/* ───────────── Messages ───────────── */
export function notice(target, message, type = 'error') {
  const el = typeof target === 'string' ? $(target) : target;
  if (!el) return;
  el.innerHTML = message ? `<div class="notice notice-${type}" role="${type === 'error' ? 'alert' : 'status'}">${esc(message)}</div>` : '';
}

export function toast(message, type = 'success') {
  let wrap = $('.toast-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'toast-wrap';
    document.body.appendChild(wrap);
  }
  const t = document.createElement('div');
  t.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
  t.setAttribute('role', 'status');
  t.textContent = message;
  wrap.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

export const loading = () => '<div class="spinner" role="status" aria-label="Loading"></div>';

export function emptyState(title, text = '', action = '', iconName = 'search') {
  return `<div class="empty"><div class="empty-icon">${icon(iconName, 26)}</div><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${action}</div>`;
}

/** Disable a button and show a spinner while `fn` runs */
export async function withLoading(button, fn) {
  if (!button) return fn();
  button.disabled = true;
  button.classList.add('is-loading');
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
  }
}

/* ───────────── Form errors from the API ({ field: message }) ───────────── */
export function clearErrors(form) {
  $$('.field-error', form).forEach((e) => e.remove());
  $$('.has-error', form).forEach((e) => e.classList.remove('has-error'));
}

export function showErrors(form, details = {}) {
  clearErrors(form);
  let first = null;
  for (const [key, message] of Object.entries(details)) {
    const input = form.querySelector(`[name="${CSS.escape(key)}"]`) || form.querySelector(`[data-error-for="${CSS.escape(key)}"]`);
    const field = input?.closest('.field') || (input?.classList.contains('field') ? input : null);
    if (!field) continue;
    field.classList.add('has-error');
    const msg = document.createElement('span');
    msg.className = 'field-error';
    msg.textContent = message;
    field.appendChild(msg);
    first = first || input;
  }
  first?.focus?.();
}

/* ───────────── Formatting (always Philippine time) ───────────── */
const TZ = 'Asia/Manila';
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-PH', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-PH', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : '');
export const fmtDateTime = (d) => (d ? `${fmtDate(d)} · ${fmtTime(d)}` : '');
export function fmtRange(start, end) {
  if (!start) return 'Schedule to be announced';
  if (!end) return fmtDateTime(start);
  const sameDay = new Date(start).toLocaleDateString('en-PH', { timeZone: TZ }) === new Date(end).toLocaleDateString('en-PH', { timeZone: TZ });
  return sameDay ? `${fmtDate(start)} · ${fmtTime(start)}–${fmtTime(end)}` : `${fmtDateTime(start)} – ${fmtDateTime(end)}`;
}
export const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export function timeAgo(d) {
  const s = Math.round((Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const days = Math.round(h / 24);
  return days < 7 ? `${days} day${days > 1 ? 's' : ''} ago` : fmtDate(d);
}

/* ───────────── Reference data (categories etc.), loaded once ───────────── */
let metaCache = null;
export async function getMeta() {
  if (!metaCache) metaCache = api('/meta').then((r) => r.data);
  return metaCache;
}

/* ───────────── Status badges ───────────── */
const DISPLAY_BADGE = {
  open: ['Open', 'green'], full: ['Full', 'coral'], closed: ['Registration closed', 'amber'], ongoing: ['Happening now', 'blue'],
  completed: ['Completed', 'gray'], cancelled: ['Cancelled', 'red'], draft: ['Draft', 'amber'], deleted: ['Deleted', 'red'],
};
const REG_BADGE = {
  pending: ['Pending approval', 'amber'], approved: ['Approved', 'green'], declined: ['Declined', 'red'], cancelled: ['Cancelled', 'gray'],
  attended: ['Attended', 'blue'], absent: ['Absent', 'red'],
};
const PAY_BADGE = {
  not_required: ['Free', 'gray'], unpaid: ['Unpaid', 'amber'], pending: ['Payment pending', 'amber'], confirmed: ['Paid', 'green'], rejected: ['Payment rejected', 'red'],
};
const badge = (map, key) => {
  const [label, color] = map[key] || [key, 'gray'];
  return `<span class="badge badge-${color}">${esc(label)}</span>`;
};
export const statusBadge = (s) => badge(DISPLAY_BADGE, s);
export const regBadge = (s) => badge(REG_BADGE, s);
export const payBadge = (s) => badge(PAY_BADGE, s);
