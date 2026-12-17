import { env } from '../config/env.js';
import { SESSION_COOKIE_NAME, sessionCookieOptions } from '../config/session.js';
import { CSRF_COOKIE_NAME, issueCsrfToken } from '../middlewares/csrf.middleware.js';
import { toPublicUser } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';

// Passport's req.login (inside authenticate) regenerates the session id → no session fixation.
export function googleCallbackSuccess(_req, res) {
  res.redirect(`${env.CLIENT_URL}/dashboard`);
}

export function getMe(req, res, next) {
  if (!req.isAuthenticated?.() || !req.user) return next(ApiError.unauthorized());
  res.json({ success: true, data: { user: toPublicUser(req.user) } });
}

export function logout(req, res, next) {
  req.logout((logoutErr) => {
    if (logoutErr) return next(logoutErr);
    // Destroy the whole session in the store, then clear both cookies.
    req.session.destroy((destroyErr) => {
      if (destroyErr) return next(destroyErr);
      res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions);
      res.clearCookie(CSRF_COOKIE_NAME, { path: '/', secure: env.isProd, httpOnly: true, sameSite: 'strict' });
      res.json({ success: true, data: { loggedOut: true } });
    });
  });
}

export function getCsrfToken(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { csrfToken: issueCsrfToken(req, res) } });
}
