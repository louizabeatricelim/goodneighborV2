'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const router = require('express').Router();
const User = require('../models/User');
const PendingSignup = require('../models/PendingSignup');
const { asyncHandler, ok, created, ApiError } = require('../utils/http');
const { v } = require('../utils/validate');
const { signToken, requireAuth } = require('../middleware/auth');
const { authLimiter, emailLimiter } = require('../middleware/common');
const { logActivity } = require('../services/activity');
const { sendAuthEmail } = require('../services/brevo');
const { env } = require('../config/env');

const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const RESET_TTL_MS = 30 * 60 * 1000;

const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function sixDigitCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

async function deliver(payload) {
  try {
    await sendAuthEmail(payload);
  } catch (err) {
    if (err.code === 'BREVO_DISABLED') {
      throw ApiError.unavailable('Email is not set up on this server yet.');
    }
    throw ApiError.unavailable('We could not send the email. Please try again in a moment.');
  }
}

function sessionPayload(user) {
  return {
    token: signToken(user),
    user: user.toJSON(),
    home: user.role === 'admin' ? '/admin.html' : '/dashboard.html',
  };
}

// POST /api/auth/register — hold the signup and email a code. The account is created in /verify-email.
router.post('/register', authLimiter, emailLimiter, asyncHandler(async (req, res) => {
  const val = v(req.body);
  const fullName = val.string('fullName', { required: true, min: 2, max: 100, label: 'Full name' });
  const email = val.email('email', { required: true });
  const password = val.password('password');
  if (req.body.confirmPassword !== req.body.password) val.fail('confirmPassword', 'Passwords do not match');
  val.done();

  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists. Try logging in instead.', { email: 'Email already registered' });
  }

  const code = sixDigitCode();
  const [passwordHash, codeHash] = await Promise.all([
    bcrypt.hash(password, 12),
    bcrypt.hash(code, 8),
  ]);
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  await PendingSignup.findOneAndUpdate(
    { email },
    { fullName, passwordHash, codeHash, attempts: 0, expiresAt },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  try {
    await deliver({
      to: email,
      subject: 'Your GoodNeighbor verification code',
      eyebrow: 'Create your account',
      title: 'Verify your',
      accent: 'email',
      intro: `Welcome to GoodNeighbor, ${fullName.split(' ')[0]}! Enter this code on the sign-up page to finish creating your account.`,
      codeLabel: 'Verification code',
      code,
      cta: 'Finish signing up',
      link: '/register.html',
      note: 'The code expires in 15 minutes. If you did not sign up for GoodNeighbor, you can safely ignore this email.',
      preheader: `Your verification code is ${code}`,
    });
  } catch (err) {
    await PendingSignup.deleteOne({ email });
    throw err;
  }

  ok(res, { email, verificationRequired: true });
}));

// POST /api/auth/verify-email — create the account once the emailed code matches
router.post('/verify-email', authLimiter, emailLimiter, asyncHandler(async (req, res) => {
  const val = v(req.body);
  const email = val.email('email', { required: true });
  const code = val.string('code', { required: true, min: 6, max: 6, label: 'Verification code', pattern: /^\d{6}$/, patternMsg: 'Enter the 6-digit code from your email' });
  val.done();

  const pending = await PendingSignup.findOne({ email });
  if (!pending || pending.expiresAt < new Date()) {
    if (pending) await pending.deleteOne();
    throw ApiError.badRequest('That code has expired. Request a new one.', { code: 'Request a new code' });
  }
  if (pending.attempts >= MAX_CODE_ATTEMPTS) {
    throw ApiError.badRequest('Too many incorrect codes. Request a new one.', { code: 'Request a new code' });
  }
  const matches = await bcrypt.compare(code, pending.codeHash);
  if (!matches) {
    pending.attempts += 1;
    await pending.save();
    throw ApiError.badRequest('That code is incorrect.', { code: 'That code is incorrect' });
  }

  if (await User.exists({ email })) {
    await pending.deleteOne();
    throw ApiError.conflict('An account with this email already exists. Try logging in instead.', { email: 'Email already registered' });
  }

  const user = new User({ fullName: pending.fullName, email, passwordHash: pending.passwordHash });
  try {
    await user.save();
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('An account with this email already exists.', { email: 'Email already registered' });
    throw err;
  }
  await pending.deleteOne();
  await logActivity(user, 'user.registered', 'User', user._id);
  created(res, sessionPayload(user));
}));

// POST /api/auth/forgot-password — email a single-use link to set a new password
router.post('/forgot-password', authLimiter, emailLimiter, asyncHandler(async (req, res) => {
  const val = v(req.body);
  const email = val.email('email', { required: true });
  val.done();

  if (!env.brevo.enabled) throw ApiError.unavailable('Email is not set up on this server yet.');

  // Same answer whether or not the account exists, so emails can't be probed
  const sent = { message: 'If an account uses that email, we sent a link to reset your password. Check your inbox.' };
  const user = await User.findOne({ email }).select('fullName accountStatus');
  if (!user || user.accountStatus !== 'active') return ok(res, sent);

  const token = crypto.randomBytes(32).toString('base64url');
  await User.updateOne({ _id: user._id }, {
    $set: { 'passwordReset.tokenHash': hashToken(token), 'passwordReset.expiresAt': new Date(Date.now() + RESET_TTL_MS) },
  });

  await deliver({
    to: email,
    subject: 'Reset your GoodNeighbor password',
    eyebrow: 'Password reset',
    title: 'Reset your',
    accent: 'password',
    intro: `Hi ${user.fullName.split(' ')[0]}, we received a request to reset the password for your GoodNeighbor account. Click the button below to choose a new one.`,
    cta: 'Change password',
    link: `/reset-password.html?token=${token}`,
    note: 'This link expires in 30 minutes and can only be used once. If you did not ask to reset your password, you can ignore this email and your password will stay the same.',
    preheader: 'Use this link to choose a new password',
  });
  await logActivity(user, 'user.password_reset_requested', 'User', user._id);
  ok(res, sent);
}));

async function findByResetToken(token, select = '') {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  return User.findOne({
    'passwordReset.tokenHash': hashToken(token),
    'passwordReset.expiresAt': { $gt: new Date() },
    accountStatus: 'active',
  }).select(select);
}

// POST /api/auth/reset-password/check { token } — is the link still valid? (for the reset page)
router.post('/reset-password/check', authLimiter, asyncHandler(async (req, res) => {
  const user = await findByResetToken(req.body.token, 'email');
  ok(res, { valid: Boolean(user), email: user ? user.email : null });
}));

// POST /api/auth/reset-password { token, password, confirmPassword } — set the new password and log in
router.post('/reset-password', authLimiter, asyncHandler(async (req, res) => {
  const val = v(req.body);
  const password = val.password('password', { label: 'New password' });
  if (req.body.confirmPassword !== req.body.password) val.fail('confirmPassword', 'Passwords do not match');
  val.done();

  const expired = 'This reset link has expired or was already used. Request a new one from the login page.';
  const found = await findByResetToken(req.body.token, '_id');
  if (!found) throw ApiError.badRequest(expired);

  // Use up the token atomically so the link works only once
  const user = await User.findOneAndUpdate(
    { _id: found._id, 'passwordReset.tokenHash': hashToken(req.body.token) },
    { $unset: { passwordReset: 1 } },
    { new: true }
  ).select('+passwordHash +tokenVersion');
  if (!user) throw ApiError.badRequest(expired);

  await user.setPassword(password);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // signs out other devices
  user.lastLoginAt = new Date();
  await user.save();
  await logActivity(user, 'user.password_reset', 'User', user._id);
  ok(res, sessionPayload(user));
}));

// POST /api/auth/login
router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const val = v(req.body);
  const email = val.email('email', { required: true });
  const password = val.string('password', { required: true, max: 128, label: 'Password' });
  val.done();

  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
  // Same message for unknown email and wrong password (no account enumeration)
  if (!user || !(await user.checkPassword(password))) {
    throw ApiError.unauthorized('Incorrect email or password');
  }
  if (user.accountStatus !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Contact the platform administrators.');
  }
  user.lastLoginAt = new Date();
  await user.save();
  await logActivity(user, 'user.login', 'User', user._id);
  ok(res, sessionPayload(user));
}));

// GET /api/auth/me
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  ok(res, { user: req.user.toJSON() });
}));

module.exports = router;
