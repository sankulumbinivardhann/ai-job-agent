// Two routers: browser OAuth redirects (mounted at /auth) and JSON endpoints (mounted at /api/auth).
import { Router } from 'express';
import passport, { LOGIN_SCOPES } from '../config/passport.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { isAuthenticated } from '../middlewares/auth.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getMe, googleCallbackSuccess, logout } from '../controllers/auth.controller.js';
import { disconnectDocs, finishDocsConnect, startDocsConnect } from '../controllers/docsAuth.controller.js';

export const oauthRouter = Router();

oauthRouter.get('/google', passport.authenticate('google', { scope: LOGIN_SCOPES, prompt: 'select_account' }));

oauthRouter.get(
  '/google/callback',
  passport.authenticate('google', { failureRedirect: `${env.CLIENT_URL}/?auth=failed`, failureMessage: false }),
  googleCallbackSuccess,
);

// Google Docs export permission, requested only when the user first exports a letter
oauthRouter.get('/google/docs', startDocsConnect);
oauthRouter.get('/google/docs/callback', finishDocsConnect);

export const authApiRouter = Router();

authApiRouter.get('/me', getMe);
authApiRouter.post('/logout', isAuthenticated, logout);
authApiRouter.post('/docs/disconnect', isAuthenticated, asyncHandler(disconnectDocs));

// OAuth failures (state mismatch, denied consent, token exchange errors) are browser
// redirects, so send the user back to the client instead of returning JSON.
// eslint-disable-next-line no-unused-vars -- Express needs the 4-argument signature
oauthRouter.use((err, _req, res, _next) => {
  logger.warn('Google OAuth failed', { name: err?.name, message: err?.message });
  res.redirect(`${env.CLIENT_URL}/?auth=failed`);
});
