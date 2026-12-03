'use strict';
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { env } = require('../config/env');
const { ApiError } = require('../utils/http');

/**
 * Login token. `v` is the user's tokenVersion: changing the password or suspending
 * the account bumps it, which makes every older token stop working.
 */
function signToken(user) {
  return jwt.sign({ sub: String(user._id), v: user.tokenVersion || 0 }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

const isAdmin = (user) => Boolean(user && user.role === 'admin');

/** Returns the user for a valid token, or throws 401/403. */
async function userFromRequest(req) {
  const [type, token] = String(req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please log in again.');
  }

  // Load fresh from the database so role / suspension changes apply right away
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || (user.tokenVersion || 0) !== payload.v) {
    throw ApiError.unauthorized('Your session has expired. Please log in again.');
  }
  if (user.accountStatus !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Contact the platform administrators.');
  }
  return user;
}

/** Only logged-in users. Sets req.user. */
async function requireAuth(req, res, next) {
  try {
    req.user = await userFromRequest(req);
    next();
  } catch (err) {
    next(err);
  }
}

/** Logged-in is optional: sets req.user if the token is valid, otherwise continues as a guest. */
async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();
  try {
    req.user = await userFromRequest(req);
  } catch {
    req.user = undefined;
  }
  next();
}

/** Admins only. Use after requireAuth. */
function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) return next(ApiError.forbidden('Administrators only'));
  next();
}

module.exports = { signToken, requireAuth, optionalAuth, requireAdmin, isAdmin };
