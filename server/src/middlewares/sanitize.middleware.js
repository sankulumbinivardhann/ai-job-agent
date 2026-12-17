// NoSQL-injection defence written for Express 5 (where req.query is a getter).
// Removes keys that start with "$" or contain "." (Mongo operators / dotted paths)
// and prototype-pollution keys, recursively, from body, params and query.

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isUnsafeKey = (key) => key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key);

function clean(value) {
  if (Array.isArray(value)) {
    for (const item of value) clean(item);
  } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (isUnsafeKey(key)) delete value[key];
      else clean(value[key]);
    }
  }
  return value;
}

// Express 5 re-parses req.query on every access, so in-place changes (hpp, sanitize,
// validation) would be lost. Turn it into a plain writable property once, up front.
export function materializeQuery(req, _res, next) {
  Object.defineProperty(req, 'query', {
    value: { ...req.query },
    writable: true,
    configurable: true,
    enumerable: true,
  });
  next();
}

export function sanitize(req, _res, next) {
  if (req.body) clean(req.body);
  if (req.params) clean(req.params);
  if (req.query) clean(req.query);
  next();
}
