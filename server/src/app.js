// Express app. Middleware order matters and follows the security spec.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import hpp from 'hpp';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { createSessionMiddleware } from './config/session.js';
import passport from './config/passport.js';
import { materializeQuery, sanitize } from './middlewares/sanitize.middleware.js';
import { generalLimiter, authLimiter } from './middlewares/rateLimit.middleware.js';
import { csrfProtection } from './middlewares/csrf.middleware.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { errorHandler } from './middlewares/error.middleware.js';
import apiRouter from './routes/index.js';
import { oauthRouter } from './routes/auth.routes.js';
import { createFrontend, isApiPath } from './frontend.js';

export function createApp() {
  const app = express();

  if (env.isProd) app.set('trust proxy', 1); // behind one reverse proxy (secure cookies, real IPs)
  app.set('query parser', 'simple'); // no nested objects from query strings

  // 0. The built React app, when deployed as one service (see Dockerfile at the project root).
  //    Handles only non-API paths, before sessions/CSRF, so static files never touch the database.
  const frontend = createFrontend();
  if (frontend) app.use((req, res, next) => (isApiPath(req.path) ? next() : frontend(req, res, next)));

  // 1. Security headers. The API returns only JSON, so the CSP can be locked down completely.
  //    (When the web app is served too, its pages get their own headers from frontend.js.)
  app.use(
    frontend ? ['/api', '/auth'] : '/',
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  // 2. CORS: exact client origin only, cookies allowed
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    }),
  );

  // Request logging in development only: method, path (no query string, so OAuth codes and
  // filters never reach the logs), status and time; no headers or bodies
  if (env.isDev) {
    morgan.token('path', (req) => req.originalUrl.split('?')[0]);
    app.use(morgan(':method :path :status :response-time ms'));
  }

  // 3. Body parsers with small limits (resume uploads use multer on their own route)
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  // 4. HTTP parameter pollution (needs a writable req.query on Express 5)
  app.use(materializeQuery);
  app.use(hpp());

  // 5. Strip $-prefixed and dotted keys (mongoose sanitizeFilter is enabled in config/db.js)
  app.use(sanitize);

  // 6. Cookies, Mongo-backed session, passport
  app.use(cookieParser());
  app.use(createSessionMiddleware());
  app.use(passport.initialize());
  app.use(passport.session());

  // 7. General rate limit on the API
  app.use('/api', generalLimiter);

  // 8. CSRF: Origin check + double-submit token on POST/PUT/PATCH/DELETE
  app.use('/api', csrfProtection);

  // 9. Routes. /auth holds the browser OAuth redirects (GET only), with a stricter limit.
  app.use('/auth', authLimiter, oauthRouter);
  app.use('/api', apiRouter);

  // 10. 404 + central error handler
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
