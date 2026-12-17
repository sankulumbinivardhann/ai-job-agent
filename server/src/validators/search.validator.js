import { z } from 'zod';
import { idParams, pagination } from './common.validator.js';

const text = (label) => z.string().trim().min(2, `${label} is too short`).max(100, `${label} is too long`);

export const startSearchSchema = {
  body: z
    .object({
      role: text('Role'),
      location: text('Location'),
      experienceYears: z.coerce.number().min(0).max(60),
    })
    .strict(),
};

export const listSearchesSchema = { query: pagination };
export const searchIdSchema = { params: idParams };
