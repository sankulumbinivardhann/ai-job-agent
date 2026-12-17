// Validates req.body / req.params / req.query against zod schemas and replaces them
// with the parsed (typed, stripped) values.
import { ApiError } from '../utils/ApiError.js';

const PARTS = ['params', 'query', 'body'];

export const validate = (schemas) => (req, _res, next) => {
  const details = [];

  for (const part of PARTS) {
    const schema = schemas[part];
    if (!schema) continue;

    const result = schema.safeParse(req[part] ?? {});
    if (result.success) {
      req[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        details.push({ path: [part, ...issue.path].join('.'), message: issue.message });
      }
    }
  }

  if (details.length) return next(ApiError.validation('Invalid input', details));
  next();
};
