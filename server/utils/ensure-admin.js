'use strict';
/**
 * Optional startup step: if ADMIN_EMAIL and ADMIN_PASSWORD are set (e.g. in Render's
 * Environment), create that administrator account, or promote/reset an existing one.
 * Safe to run on every start. Remove the variables once you can log in.
 */
const User = require('../models/User');

async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = (process.env.ADMIN_NAME || 'Platform Admin').trim();
  if (!email || !password) return;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error('[admin] ADMIN_EMAIL is not a valid email; skipping.');
    return;
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    console.error('[admin] ADMIN_PASSWORD must be 8+ characters with letters and numbers; skipping.');
    return;
  }

  let user = await User.findOne({ email }).select('+passwordHash');
  if (user) {
    user.role = 'admin';
    user.accountStatus = 'active';
  } else {
    user = new User({ email, fullName: name.length >= 2 ? name : 'Platform Admin', role: 'admin' });
  }
  await user.setPassword(password);
  await user.save();
  console.log(`[admin] Administrator ready: ${email}. Remove ADMIN_EMAIL/ADMIN_PASSWORD from the environment now.`);
}

module.exports = { ensureAdmin };
