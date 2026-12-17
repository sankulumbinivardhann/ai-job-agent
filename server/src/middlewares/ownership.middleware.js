// Loads a user-owned document by :id, filtered by req.user. Another user's document
// gives 404 (not 403) so ids can't be probed. The document is attached as req.resource.
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

export const loadOwned = (Model, { param = 'id', select, notFoundMessage = 'Not found' } = {}) =>
  asyncHandler(async (req, _res, next) => {
    let query = Model.findOne({ _id: req.params[param], user: req.user._id });
    if (select) query = query.select(select);
    const doc = await query.lean();
    if (!doc) throw ApiError.notFound(notFoundMessage);
    req.resource = doc;
    next();
  });
