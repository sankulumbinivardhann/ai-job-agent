import { z } from 'zod';
import { idParams, objectId } from './common.validator.js';
import { SAVED_JOB_STATUSES } from '../models/SavedJob.model.js';

const status = z.enum(SAVED_JOB_STATUSES);

export const saveJobSchema = {
  body: z.object({ jobId: objectId, status: status.optional() }).strict(),
};

export const updateSavedJobSchema = {
  params: idParams,
  body: z
    .object({ status, notes: z.string().trim().max(2000) })
    .partial()
    .strict()
    .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to update' }),
};

export const savedJobIdSchema = { params: idParams };
