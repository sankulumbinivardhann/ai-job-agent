import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.middleware.js';
import { loadOwned } from '../middlewares/ownership.middleware.js';
import { exportLimiter } from '../middlewares/rateLimit.middleware.js';
import { CoverLetter } from '../models/CoverLetter.model.js';
import { coverLetterIdSchema, updateCoverLetterSchema } from '../validators/coverLetter.validator.js';
import * as letters from '../controllers/coverLetter.controller.js';

const router = Router();
const owned = loadOwned(CoverLetter, { notFoundMessage: 'Cover letter not found' });

router.get('/:id', validate(coverLetterIdSchema), owned, asyncHandler(letters.getCoverLetter));
router.patch('/:id', validate(updateCoverLetterSchema), owned, asyncHandler(letters.updateCoverLetter));
router.post('/:id/export', exportLimiter, validate(coverLetterIdSchema), owned, asyncHandler(letters.exportCoverLetter));

export default router;
