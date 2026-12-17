import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.middleware.js';
import { loadOwned } from '../middlewares/ownership.middleware.js';
import { Job } from '../models/Job.model.js';
import { aiLimiter } from '../middlewares/rateLimit.middleware.js';
import { jobIdSchema } from '../validators/job.validator.js';
import { generateCoverLetterSchema } from '../validators/coverLetter.validator.js';
import * as jobs from '../controllers/job.controller.js';
import * as letters from '../controllers/coverLetter.controller.js';

const router = Router();
const ownedJob = loadOwned(Job, { notFoundMessage: 'Job not found' });

router.get('/:id', validate(jobIdSchema), ownedJob, asyncHandler(jobs.getJob));
// Single Gemini call per request; the draft is saved as a new CoverLetter version
router.post('/:id/cover-letter', aiLimiter, validate(generateCoverLetterSchema), ownedJob, asyncHandler(letters.generateCoverLetter));

export default router;
