/**
 * Talks to the backend. Every page uses this instead of calling fetch() directly.
 *
 *   import { api, session } from '/js/api.js';
 *   const { data, meta } = await api('/initiatives', { query: { page: 2 } });
 *   await api('/registrations', { method: 'POST', body: { initiativeId } });
 *   await api('/files/images', { method: 'POST', form: formData });   // file uploads
 *
 * Errors throw an ApiError with .status, .message and .details (field -> message).
 */

const TOKEN_KEY = 'gn_token';
const USER_KEY = 'gn_user';

// localStorage can throw (private mode, blocked storage), so every access is wrapped.
function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return null;
  }
  return null;
}

/** Who is logged in (saved in the browser) */
export const session = {
  get token() {
    return store(TOKEN_KEY);
  },
  get user() {
    try {
      return JSON.parse(store(USER_KEY) || 'null');
    } catch {
      return null;
    }
  },
  get isLoggedIn() {
    return Boolean(this.token);
  },
  save({ token, user }) {
    if (token) store(TOKEN_KEY, token);
    if (user) store(USER_KEY, JSON.stringify(user));
  },
  clear() {
    store(TOKEN_KEY, null);
    store(USER_KEY, null);
  },
};

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

export async function api(path, { method = 'GET', body, form, query, headers = {} } = {}) {
  let url = `/api${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') params.set(k, v);
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const h = { ...headers };
  if (session.token) h.Authorization = `Bearer ${session.token}`;
  let payload;
  if (form) payload = form; // the browser sets the multipart Content-Type itself
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, { method, headers: h, body: payload });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection and try again.');
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    /* empty or non-JSON response */
  }

  if (!res.ok || json?.success === false) {
    // Token expired, changed password, or suspended: forget the login
    if (res.status === 401 && session.token) session.clear();
    const err = json?.error || {};
    throw new ApiError(res.status, err.message || 'Something went wrong. Please try again.', err.details);
  }
  return { data: json?.data, meta: json?.meta };
}
