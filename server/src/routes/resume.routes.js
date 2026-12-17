import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadResumeFile } from '../middlewares/upload.middleware.js';
import { resumeUploadLimiter } from '../middlewares/rateLimit.middleware.js';
import { updateProfileSchema } from '../validators/resume.validator.js';
import * as resume from '../controllers/resume.controller.js';

// Resources are always scoped to req.user (one active resume per user), so no :id is needed.
const router = Router();

router.get('/', asyncHandler(resume.getResume));
router.post('/', resumeUploadLimiter, uploadResumeFile, asyncHandler(resume.uploadResume));
router.patch('/profile', validate(updateProfileSchema), asyncHandler(resume.updateProfile));
router.delete('/', asyncHandler(resume.deleteResume));
router.get('/file', asyncHandler(resume.openResumeFile));

export default router;
