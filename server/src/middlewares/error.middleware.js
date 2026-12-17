// Central error handler: every error leaves the API as
// { success: false, error: { code, message, details? } }. No stack traces in production.
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

function normalize(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return ApiError.validation('Invalid input', details);
  }
  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid value for ${err.path}`, 'VALIDATION_ERROR');
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    return ApiError.validation('Invalid data', details);
  }
  if (err?.code === 11000) {
    return ApiError.conflict('This item already exists', 'DUPLICATE');
  }
  // body-parser errors
  if (err?.type === 'entity.parse.failed') return ApiError.badRequest('Malformed JSON body', 'INVALID_JSON');
  if (err?.type === 'entity.too.large') return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  // multer errors (upload middleware)
  if (err?.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : 'Invalid file upload';
    return ApiError.badRequest(message, 'UPLOAD_ERROR');
  }
  // csrf-csrf throws an http-errors 403 with this code
  if (err?.code === 'EBADCSRFTOKEN') return ApiError.forbidden('Invalid or missing CSRF token', 'CSRF_INVALID');

  return null;
}

// eslint-disable-next-line no-unused-vars -- Express needs the 4-argument signature
export function errorHandler(err, req, res, _next) {
  const apiError = normalize(err) ?? ApiError.internal();
  const isServerError = apiError.statusCode >= 500;

  if (isServerError) {
    logger.error(`${req.method} ${req.originalUrl.split('?')[0]} failed`, {
      name: err?.name,
      message: err?.message,
      ...(env.isProd ? {} : { stack: err?.stack }),
    });
  }

  if (res.headersSent) return res.end();

  const body = {
    success: false,
    error: {
      code: apiError.code,
      // Hide internal messages for unexpected 500s in production
      message: isServerError && env.isProd && !(err instanceof ApiError) ? 'Something went wrong' : apiError.message,
    },
  };
  if (apiError.details) body.error.details = apiError.details;
  if (!env.isProd && isServerError && err?.stack) body.error.stack = err.stack;

  res.status(apiError.statusCode).json(body);
}
