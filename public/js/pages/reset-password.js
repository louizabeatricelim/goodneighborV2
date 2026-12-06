import { api, session } from '../api.js';
import { initPage } from '../layout.js';
import { $, alertBox, showErrors, clearErrors, setBusy, params } from '../ui.js';

// Not 'guest': someone who is logged in may still follow a reset link from their email
await initPage({});

const notice = $('#notice');
const form = $('#reset-form');
const sub = $('#reset-sub');
// Keep the token out of the address bar and history once read; sessionStorage keeps it across a reload
const token = params().get('token') || sessionStorage.getItem('gn_reset_token') || '';
if (params().get('token')) {
  sessionStorage.setItem('gn_reset_token', token);
  history.replaceState(null, '', location.pathname);
}

const LINK_PROBLEM = 'This reset link has expired or was already used. You can request a new one.';

function showProblem(msg) {
  sessionStorage.removeItem('gn_reset_token');
  form.hidden = true;
  sub.textContent = 'This link can no longer be used.';
  notice.innerHTML = `${alertBox('warning', msg)}<p class="text-center mt-3 mb-0"><a class="btn btn-primary" href="/login.html?forgot=1">Request a new link</a></p>`;
}

if (!token) {
  showProblem(LINK_PROBLEM);
} else {
  try {
    const { data } = await api('/auth/reset-password/check', { method: 'POST', body: { token }, redirectOn401: false });
    if (data.valid) {
      sub.textContent = `Set a new password for ${data.email}.`;
      form.hidden = false;
      form.password.focus();
    } else {
      showProblem(LINK_PROBLEM);
    }
  } catch (err) {
    sub.textContent = '';
    notice.innerHTML = alertBox('error', err.message);
  }
}

const bar = $('#pw-bar');
form.password.addEventListener('input', () => {
  const p = form.password.value;
  let score = 0;
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;
  if (/[A-Za-z]/.test(p) && /\d/.test(p)) score++;
  if (/[^A-Za-z0-9]/.test(p) || /[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
  bar.style.width = `${(score / 4) * 100}%`;
  bar.style.background = ['#c8372d', '#c8372d', '#f59e0b', '#0a7c8c', '#15803d'][score];
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors(form);
  const password = form.password.value;
  const confirmPassword = form.confirmPassword.value;
  const errs = {};
  if (password.length < 8) errs.password = 'Password must be at least 8 characters';
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) errs.password = 'Password must contain at least one letter and one number';
  if (password !== confirmPassword) errs.confirmPassword = 'Passwords do not match';
  if (showErrors(form, errs)) return;

  const btn = form.querySelector('button[type=submit]');
  setBusy(btn, true, 'Saving…');
  notice.innerHTML = '';
  try {
    const { data } = await api('/auth/reset-password', { method: 'POST', body: { token, password, confirmPassword }, redirectOn401: false });
    sessionStorage.removeItem('gn_reset_token');
    session.set(data.token, data.user);
    form.hidden = true;
    sub.textContent = 'Your password was changed. Taking you to your dashboard…';
    notice.innerHTML = alertBox('success', 'Password changed. You are now logged in.');
    setTimeout(() => { location.href = data.home; }, 1200);
  } catch (err) {
    setBusy(btn, false);
    if (!err.details || !Object.keys(err.details).length) showProblem(err.message);
    else { notice.innerHTML = alertBox('error', err.message); showErrors(form, err.details); }
  }
});
