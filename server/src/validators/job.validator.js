import { z } from 'zod';
import { idParams } from './common.validator.js';

// Query strings arrive as text; "true"/"1" enable the salary filter.
const boolFlag = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

export const listJobsSchema = {
  params: idParams,
  query: z.object({
    minScore: z.coerce.number().int().min(0).max(100).default(0),
    location: z.string().trim().max(100).optional(),
    hasSalary: boolFlag,
    sort: z.enum(['score', 'date']).default('score'),
  }),
};

export const jobIdSchema = { params: idParams };
