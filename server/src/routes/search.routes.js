import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.middleware.js';
import { loadOwned } from '../middlewares/ownership.middleware.js';
import { searchLimiter } from '../middlewares/rateLimit.middleware.js';
import { Search } from '../models/Search.model.js';
import { listSearchesSchema, searchIdSchema, startSearchSchema } from '../validators/search.validator.js';
import * as search from '../controllers/search.controller.js';
import { listJobsSchema } from '../validators/job.validator.js';
import * as jobs from '../controllers/job.controller.js';

const router = Router();
const ownedSearch = (select) => [validate(searchIdSchema), loadOwned(Search, { select, notFoundMessage: 'Search not found' })];

router.post('/', searchLimiter, validate(startSearchSchema), asyncHandler(search.startSearch));
router.get('/', validate(listSearchesSchema), asyncHandler(search.listSearches));
router.get('/:id', ...ownedSearch(), search.getSearch);
router.get('/:id/stream', ...ownedSearch('_id status'), asyncHandler(search.streamSearch));
router.get(
  '/:id/jobs',
  validate(listJobsSchema),
  loadOwned(Search, { select: '_id', notFoundMessage: 'Search not found' }),
  asyncHandler(jobs.listSearchJobs),
);
router.post('/:id/cancel', ...ownedSearch('_id status'), asyncHandler(search.cancelSearch));
router.delete('/:id', ...ownedSearch('_id status user'), asyncHandler(search.deleteSearch));

export default router;
