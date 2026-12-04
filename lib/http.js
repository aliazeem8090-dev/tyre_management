import { ensureSchema } from './db.js';
import { isLoggedIn } from './auth.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const bad = msg => new HttpError(400, msg);
export const notFound = msg => new HttpError(404, msg);

/**
 * Wraps a map of { GET, POST, PATCH, DELETE } handlers with:
 * login check, schema setup, JSON body parsing and consistent error replies.
 */
export function route(handlers, { auth = true } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const fn = handlers[req.method];
    if (!fn) {
      res.setHeader('Allow', Object.keys(handlers).join(', '));
      return res.status(405).json({ error: 'Method not allowed' });
    }
    try {
      if (auth && !isLoggedIn(req)) throw new HttpError(401, 'Not logged in');
      if (typeof req.body === 'string') {
        try { req.body = JSON.parse(req.body || '{}'); } catch { throw bad('Invalid JSON'); }
      }
      req.body = req.body || {};
      await ensureSchema();
      const out = await fn(req, res);
      if (!res.headersSent) res.status(200).json(out ?? { ok: true });
    } catch (err) {
      const { status, message } = toHttp(err);
      if (status >= 500) console.error(err);
      if (!res.headersSent) res.status(status).json({ error: message });
    }
  };
}

function toHttp(err) {
  if (err instanceof HttpError) return err;
  switch (err.code) {
    case '23505': return { status: 409, message: 'That name already exists.' };
    case '23514': return { status: 400, message: 'Not enough stock, or a value is negative.' };
    case '22P02': return { status: 400, message: 'Invalid id.' };
    case '23503': return { status: 400, message: 'The company or size no longer exists.' };
  }
  return { status: 500, message: 'Server error. Please try again.' };
}

/* ---- Input helpers ---- */
export function text(v, field, max = 60) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) throw bad(`${field} is required.`);
  if (s.length > max) throw bad(`${field} is too long (max ${max} characters).`);
  return s;
}

export function int(v, field, { min = 0, max = 1_000_000 } = {}) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${field} must be a whole number${min > 0 ? ` of at least ${min}` : ''}.`);
  return n;
}

export function money(v, field) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) throw bad(`${field} must be a number of 0 or more.`);
  return Math.round(n * 100) / 100;
}

export function id(v, field = 'id') {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw bad(`Invalid ${field}.`);
  return v;
}
