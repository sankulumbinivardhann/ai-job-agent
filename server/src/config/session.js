// Server-side sessions stored in MongoDB, sharing the mongoose connection.
// Must be created after connectDB() (server.js guarantees this order).
import session from 'express-session';
import mongoose from 'mongoose';
import { MongoStore } from 'connect-mongo';
import { env } from './env.js';

export const SESSION_COOKIE_NAME = 'ja.sid';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const sessionCookieOptions = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'lax', // must be lax so the cookie survives the OAuth redirect back from Google
  path: '/',
};

export function createSessionMiddleware() {
  return session({
    name: SESSION_COOKIE_NAME,
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    proxy: env.isProd,
    cookie: { ...sessionCookieOptions, maxAge: SEVEN_DAYS_MS },
    store: MongoStore.create({
      client: mongoose.connection.getClient(), // reuse the mongoose connection pool
      collectionName: 'sessions',
      ttl: SEVEN_DAYS_MS / 1000,
      autoRemove: 'native',
      touchAfter: 60 * 60, // write an unchanged session at most once an hour
    }),
  });
}
