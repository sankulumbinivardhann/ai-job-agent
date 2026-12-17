// CSRF protection for state-changing requests:
//  1. Origin/Referer must match CLIENT_URL.
//  2. Double-submit cookie (csrf-csrf), token bound to the session id, sent in X-CSRF-Token.
import crypto from 'node:crypto';
import { doubleCsrf } from 'csrf-csrf';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Separate key derived from SESSION_SECRET so the raw session secret isn't reused.
const csrfSecret = crypto.createHmac('sha256', env.SESSION_SECRET).update('csrf-token-secret').digest('hex');

// __Host- prefix requires Secure, so it's only used in production (HTTPS).
export const CSRF_COOKIE_NAME = env.isProd ? '__Host-ja.csrf' : 'ja.csrf';

const { generateCsrfToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => csrfSecret,
  getSessionIdentifier: (req) => req.sessionID,
  cookieName: CSRF_COOKIE_NAME,
  cookieOptions: { httpOnly: true, sameSite: 'strict', secure: env.isProd, path: '/' },
  getCsrfTokenFromRequest: (req) => req.headers['x-csrf-token'],
  errorConfig: { statusCode: 403, code: 'EBADCSRFTOKEN', message: 'Invalid or missing CSRF token' },
});

function requestOrigin(req) {
  if (req.headers.origin) return req.headers.origin;
  const referer = req.headers.referer;
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function originCheck(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (requestOrigin(req) !== env.CLIENT_URL) {
    return next(ApiError.forbidden('Request origin not allowed', 'CSRF_INVALID'));
  }
  next();
}

export const csrfProtection = [originCheck, doubleCsrfProtection];

// Issues a token for the current session (also sets the paired cookie).
export function issueCsrfToken(req, res) {
  return generateCsrfToken(req, res, { overwrite: true });
}
