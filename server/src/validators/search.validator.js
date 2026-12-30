import { z } from 'zod';
import { idParams, pagination } from './common.validator.js';

const text = (label) => z.string().trim().min(2, `${label} is too short`).max(100, `${label} is too long`);

export const MAX_SEARCH_LOCATIONS = 3;
const REMOTE_WORDS = /^(remote|anywhere|work from home|wfh)$/i;

// 1-3 places to search. Remote jobs are always searched too, so a typed "Remote" is dropped
// rather than counted; duplicates (case-insensitive) are removed.
const locations = z
  .array(z.string().trim().min(2, 'Location is too short').max(50, 'Location is too long'))
  .max(MAX_SEARCH_LOCATIONS + 1, `Add at most ${MAX_SEARCH_LOCATIONS} locations`)
  .transform((list) => {
    const seen = new Set();
    return list.filter((l) => {
      const key = l.toLowerCase();
      if (REMOTE_WORDS.test(l) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  })
  .refine((list) => list.length >= 1, 'Add at least one city or country. Remote jobs are always included.')
  .refine((list) => list.length <= MAX_SEARCH_LOCATIONS, `Add at most ${MAX_SEARCH_LOCATIONS} locations`);

export const startSearchSchema = {
  body: z
    .object({
      role: text('Role'),
      locations,
      experienceYears: z.coerce.number().min(0).max(60),
    })
    .strict(),
};

export const listSearchesSchema = { query: pagination };
export const searchIdSchema = { params: idParams };
