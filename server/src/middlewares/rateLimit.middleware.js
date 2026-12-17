// Rate limiters. User-scoped limiters key by user id once signed in, otherwise by IP.
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

const MINUTE = 60 * 1000;

const jsonHandler = (message) => (_req, res, _next, options) => {
  res.status(options.statusCode).json({ success: false, error: { code: 'RATE_LIMITED', message } });
};

const userOrIpKey = (req) => (req.user?._id ? `user:${req.user._id}` : `ip:${ipKeyGenerator(req.ip)}`);

const base = { standardHeaders: 'draft-8', legacyHeaders: false };

// All /api traffic
export const generalLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 300,
  handler: jsonHandler('Too many requests, please slow down.'),
});

// OAuth endpoints
export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 20,
  handler: jsonHandler('Too many sign-in attempts, please try again later.'),
});

// Starting agent searches
export const searchLimiter = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  limit: 10,
  keyGenerator: userOrIpKey,
  skipFailedRequests: true, // rejected starts (no resume, already running) don't use up the quota
  handler: jsonHandler('Search limit reached (10 per hour). Please try again later.'),
});

// Gemini generation endpoints (cover letters)
export const aiLimiter = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  limit: 20,
  keyGenerator: userOrIpKey,
  handler: jsonHandler('Generation limit reached (20 per hour). Please try again later.'),
});

// Resume uploads (each one runs PDF parsing + a Gemini call)
export const resumeUploadLimiter = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  limit: 10,
  keyGenerator: userOrIpKey,
  handler: jsonHandler('Upload limit reached (10 per hour). Please try again later.'),
});

// Google Docs exports (each one creates a file in the user's Drive)
export const exportLimiter = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  limit: 30,
  keyGenerator: userOrIpKey,
  handler: jsonHandler('Export limit reached (30 per hour). Please try again later.'),
});
