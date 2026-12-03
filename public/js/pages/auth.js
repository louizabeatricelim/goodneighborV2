// Log in (login.html) and Sign up (register.html)
import { api, session } from '/js/api.js';
import { initPage, notice, showErrors, clearErrors, withLoading, $, param } from '/js/ui.js';

/** Only allow redirects inside this site (blocks ?next=https://evil.com) */
function safeNext(fallback) {
  const next = param('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}

const user = await initPage();
if (user) location.replace(safeNext(user.role === 'admin' ? '/admin.html' : '/dashboard.html'));

const formData = (form) => Object.fromEntries(new FormData(form));

/* ---------- Log in ---------- */
const loginForm = $('#login-form');
if (loginForm) {
  if (param('next')) notice('#notice', 'Please log in to continue.', 'info');
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    notice('#notice', '');
    clearErrors(loginForm);
    const body = formData(loginForm);
    if (!body.email || !body.password) return notice('#notice', 'Enter your email and password.');

    withLoading(loginForm.querySelector('button[type=submit]'), async () => {
      try {
        const { data } = await api('/auth/login', { method: 'POST', body });
        session.save(data);
        location.href = safeNext(data.home);
      } catch (err) {
        notice('#notice', err.message);
        showErrors(loginForm, err.details);
      }
    });
  });
}

/* ---------- Sign up ---------- */
const registerForm = $('#register-form');
if (registerForm) {
  const pw = $('#password');
  const bar = $('#pw-bar');

  // Password strength bar: length, letters + numbers, symbols / mixed case
  pw.addEventListener('input', () => {
    const v = pw.value;
    let score = 0;
    if (v.length >= 8) score++;
    if (/[A-Za-z]/.test(v) && /\d/.test(v)) score++;
    if (v.length >= 12 || /[^A-Za-z0-9]/.test(v) || (/[a-z]/.test(v) && /[A-Z]/.test(v))) score++;
    bar.style.width = `${(score / 3) * 100}%`;
    bar.style.background = ['var(--red)', 'var(--red)', 'var(--amber)', 'var(--teal)'][score];
  });

  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    notice('#notice', '');
    const body = formData(registerForm);

    // Quick checks before calling the server (the server checks again)
    const errors = {};
    if (!body.fullName.trim()) errors.fullName = 'Full name is required';
    if (!body.email.trim()) errors.email = 'Email is required';
    if (body.password.length < 8 || !/[A-Za-z]/.test(body.password) || !/\d/.test(body.password)) {
      errors.password = 'Use at least 8 characters with letters and numbers';
    }
    if (body.confirmPassword !== body.password) errors.confirmPassword = 'Passwords do not match';
    if (Object.keys(errors).length) return showErrors(registerForm, errors);
    clearErrors(registerForm);

    withLoading(registerForm.querySelector('button[type=submit]'), async () => {
      try {
        const { data } = await api('/auth/register', { method: 'POST', body });
        session.save(data);
        location.href = safeNext(data.home);
      } catch (err) {
        notice('#notice', err.message);
        showErrors(registerForm, err.details);
      }
    });
  });
}
