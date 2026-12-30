// Serves the built React app from the API process, so the whole project runs as ONE service
// (one URL, one deploy). The browser then talks to a single origin, which the session cookie
// and the CSRF origin check rely on.
//
// Enabled only when the build exists: CLIENT_DIST_DIR, or ../public next to src/ (where the
// root Dockerfile copies client/dist). In local development Vite serves the client instead.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { logger } from './utils/logger.js';

const DEFAULT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

/** /api/* and /auth/* belong to the backend; everything else is the single-page app. */
export const isApiPath = (p) => /^\/(api|auth)(\/|$)/.test(p);

export function createFrontend(dir = process.env.CLIENT_DIST_DIR || DEFAULT_DIR) {
  const indexFile = path.join(dir, 'index.html');
  if (!fs.existsSync(indexFile)) return null;
  logger.info(`Serving the web app from ${dir}`);

  const router = express.Router();

  // Page CSP: only our own scripts; images may come from https (company logos, Google avatars).
  router.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false, // external logo/avatar images don't send CORP headers
    }),
  );

  // Hashed build assets never change: cache for a year
  // (a missing asset is a plain 404, never the app shell: an old cached page asking for a
  //  replaced file should fail clearly)
  router.use('/assets', express.static(path.join(dir, 'assets'), { immutable: true, maxAge: '1y' }), (req, res) =>
    res.sendStatus(404),
  );
  // Other files (favicon.svg, ...): always revalidate
  router.use(express.static(dir, { index: false, maxAge: 0 }));

  // Any other GET is a client-side route (/dashboard, /search/123, ...): send the app shell
  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });

  return router;
}
