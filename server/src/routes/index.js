// Mounts every API router under /api (mounted in app.js).
import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';
import { getCsrfToken } from '../controllers/auth.controller.js';
import { authApiRouter } from './auth.routes.js';
import { isAuthenticated } from '../middlewares/auth.middleware.js';
import resumeRouter from './resume.routes.js';
import searchRouter from './search.routes.js';
import jobRouter from './job.routes.js';
import savedJobRouter from './savedJob.routes.js';
import coverLetterRouter from './coverLetter.routes.js';

const router = Router();

// Public endpoints
router.get('/health', getHealth);
router.get('/csrf-token', getCsrfToken);
router.use('/auth', authApiRouter); // /me is public (returns 401 itself); /logout requires auth

// Everything below requires a signed-in user
router.use(isAuthenticated);

router.use('/resume', resumeRouter);
router.use('/searches', searchRouter);
router.use('/jobs', jobRouter);
router.use('/saved-jobs', savedJobRouter);
router.use('/cover-letters', coverLetterRouter);

export default router;
