import { ApiError } from '../utils/ApiError.js';

export function isAuthenticated(req, _res, next) {
  if (req.isAuthenticated?.() && req.user) return next();
  next(ApiError.unauthorized());
}
