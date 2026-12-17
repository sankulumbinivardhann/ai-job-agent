import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.middleware.js';
import { loadOwned } from '../middlewares/ownership.middleware.js';
import { SavedJob } from '../models/SavedJob.model.js';
import { saveJobSchema, savedJobIdSchema, updateSavedJobSchema } from '../validators/savedJob.validator.js';
import * as saved from '../controllers/savedJob.controller.js';

const router = Router();
const owned = loadOwned(SavedJob, { notFoundMessage: 'Saved job not found' });

router.get('/', asyncHandler(saved.listSavedJobs));
router.post('/', validate(saveJobSchema), asyncHandler(saved.saveJob));
router.patch('/:id', validate(updateSavedJobSchema), owned, asyncHandler(saved.updateSavedJob));
router.delete('/:id', validate(savedJobIdSchema), owned, asyncHandler(saved.deleteSavedJob));

export default router;
