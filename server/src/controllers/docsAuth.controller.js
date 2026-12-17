// Browser redirects for connecting Google Docs (incremental OAuth), plus disconnect.
import passport from '../config/passport.js';
import { env } from '../config/env.js';
import { DOCS_SCOPE, disconnectDocs as disconnectDocsService } from '../services/googleDocs.service.js';
import { docsConnectQuerySchema } from '../validators/coverLetter.validator.js';
import { logger } from '../utils/logger.js';

const DEFAULT_RETURN = '/dashboard';

// Only paths we build ourselves are ever stored, so this cannot become an open redirect
const backTo = (path, result) => `${env.CLIENT_URL}${path}?docs=${result}`;

export function startDocsConnect(req, res, next) {
  if (!req.isAuthenticated?.() || !req.user) return res.redirect(`${env.CLIENT_URL}/?auth=required`);

  const query = docsConnectQuerySchema.safeParse(req.query);
  req.session.docsReturnTo = query.success && query.data.letter ? `/letters/${query.data.letter}` : DEFAULT_RETURN;

  passport.authorize('google-docs', {
    scope: [DOCS_SCOPE],
    accessType: 'offline', // get a refresh token
    prompt: 'consent', // always return a refresh token, even on reconnect
    includeGrantedScopes: true,
    loginHint: req.user.email,
  })(req, res, next);
}

export function finishDocsConnect(req, res, next) {
  if (!req.isAuthenticated?.() || !req.user) return res.redirect(`${env.CLIENT_URL}/?auth=required`);

  const returnTo = req.session.docsReturnTo ?? DEFAULT_RETURN;
  delete req.session.docsReturnTo;

  passport.authorize('google-docs', (err, account, info) => {
    if (err || !account) {
      // Log the reason only (never tokens or the query string)
      logger.warn('Google Docs connect failed', { reason: info?.message ?? err?.name ?? 'denied' });
      const result = info?.message === 'account_mismatch' ? 'mismatch' : 'failed';
      return res.redirect(backTo(returnTo, result));
    }
    res.redirect(backTo(returnTo, 'connected'));
  })(req, res, next);
}

export async function disconnectDocs(req, res) {
  await disconnectDocsService(req.user._id);
  res.json({ success: true, data: { googleDocsConnected: false } });
}
