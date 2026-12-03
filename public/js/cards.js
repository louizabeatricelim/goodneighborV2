/**
 * Reusable pieces for lists: initiative cards, the pager, and a pop-up form (modal).
 */
import { esc, icon, fmtRange, peso, statusBadge, regBadge, $ } from '/js/ui.js';

/** Cover area: the uploaded photo, or a colored pattern based on the category */
export function cover(item, { badge = true, extraClass = '' } = {}) {
  const img = item.coverImage ? `<img src="/api/files/public/${esc(item.coverImage)}" alt="" loading="lazy">` : '<div class="pattern"></div>';
  const b = badge ? statusBadge(item.displayStatus) : '';
  return `<div class="i-cover ${extraClass}" data-cat="${esc(item.category || 'other')}">${img}${b}</div>`;
}

export function placeText(loc = {}) {
  return [loc.name, loc.city].filter(Boolean).join(', ') || 'Location to be announced';
}

function slotsText(item) {
  if (!item.capacity) return '';
  const left = item.slotsAvailable ?? item.capacity - (item.slotsTaken || 0);
  if (left <= 0) return '<span class="slots low">Full</span>';
  return `<span class="slots ${left <= Math.max(3, item.capacity * 0.15) ? 'low' : ''}">${left} of ${item.capacity} slots left</span>`;
}

/** One initiative card (links to the details page) */
export function initiativeCard(item, categories = {}) {
  const fee = item.payment?.isPaid ? `<span>${peso(item.payment.fee)}</span>` : '<span class="ok">Free</span>';
  const mine = item.myRegistrationStatus ? regBadge(item.myRegistrationStatus) : '';
  return `<a class="card card-link i-card" href="/initiative.html?id=${esc(item._id)}">
    ${cover(item)}
    <div class="i-body">
      <div class="row-between"><span class="i-cat">${esc(categories[item.category] || 'Health initiative')}</span>${mine}</div>
      <div class="i-title">${esc(item.title)}</div>
      <div class="i-meta">
        <span>${icon('calendar', 15)} ${esc(fmtRange(item.startAt, item.endAt))}</span>
        <span>${icon('pin', 15)} ${esc(placeText(item.location))}</span>
      </div>
      <div class="i-foot">${slotsText(item)}${fee}</div>
    </div>
  </a>`;
}

export function cardsGrid(items, categories) {
  return `<div class="cards-grid">${items.map((i) => initiativeCard(i, categories)).join('')}</div>`;
}

/** Previous / Next buttons. onPage(newPage) is called when clicked. */
export function renderPager(el, meta, onPage) {
  const target = typeof el === 'string' ? $(el) : el;
  if (!target) return;
  if (!meta || meta.totalPages <= 1) {
    target.innerHTML = '';
    return;
  }
  target.innerHTML = `<div class="pager">
    <button class="btn btn-secondary btn-sm" data-p="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>← Previous</button>
    <span>Page ${meta.page} of ${meta.totalPages}</span>
    <button class="btn btn-secondary btn-sm" data-p="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next →</button>
  </div>`;
  target.querySelectorAll('[data-p]').forEach((b) =>
    b.addEventListener('click', () => {
      onPage(Number(b.dataset.p));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );
}

/**
 * Pop-up form. Resolves with the form values when submitted, or null if closed.
 * onSubmit(values) may throw an error to keep the dialog open and show the message.
 *
 *   await openModal({ title: 'Cancel registration', fields: '<textarea name="reason">', submitLabel: 'Cancel it', onSubmit });
 */
export function openModal({ title, intro = '', fields = '', submitLabel = 'Confirm', danger = false, onSubmit }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal';
    dlg.innerHTML = `<form method="dialog" class="modal-form" novalidate>
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close" style="border:0;background:none">${icon('x', 20)}</button></div>
      <div class="modal-body stack">
        ${intro ? `<p class="muted mb-0">${intro}</p>` : ''}
        ${fields}
        <div class="modal-notice"></div>
        <div class="form-actions" style="margin-top:0">
          <button type="button" class="btn btn-ghost" data-close>Close</button>
          <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitLabel)}</button>
        </div>
      </div>
    </form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    const close = (value) => {
      dlg.close();
      dlg.remove();
      resolve(value);
    };
    dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close(null)));
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      btn.classList.add('is-loading');
      try {
        if (onSubmit) await onSubmit(values, form);
        close(values);
      } catch (err) {
        form.querySelector('.modal-notice').innerHTML = `<div class="notice notice-error">${esc(err.message)}</div>`;
        btn.disabled = false;
        btn.classList.remove('is-loading');
      }
    });
    dlg.showModal();
    form.querySelector('input, textarea, select')?.focus();
  });
}
