import { z } from 'zod';
import { idParams, objectId } from './common.validator.js';
import { COVER_LETTER_MAX_LENGTH } from '../models/CoverLetter.model.js';

// POST /api/jobs/:id/cover-letter takes no options: the job and resume come from the database
export const generateCoverLetterSchema = { params: idParams, body: z.strictObject({}) };

export const coverLetterIdSchema = { params: idParams };

export const updateCoverLetterSchema = {
  params: idParams,
  body: z.strictObject({
    content: z.string().trim().min(1, 'The letter cannot be empty').max(COVER_LETTER_MAX_LENGTH),
  }),
};

// GET /auth/google/docs?letter=<id>: where to send the user back after connecting
export const docsConnectQuerySchema = z.object({ letter: objectId.optional() });
