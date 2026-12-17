import api, { unwrap } from './axios.js';

// Idempotent: saving an already-saved job returns it (optionally with a new status).
export const saveJob = (jobId, status) =>
  unwrap(api.post('/api/saved-jobs', status ? { jobId, status } : { jobId })).then((d) => d.savedJob);

export const updateSavedJob = (id, changes) =>
  unwrap(api.patch(`/api/saved-jobs/${encodeURIComponent(id)}`, changes)).then((d) => d.savedJob);

export const unsaveJob = (id) => unwrap(api.delete(`/api/saved-jobs/${encodeURIComponent(id)}`));

// { groups: { saved: [...], applied: [...], interview: [...], rejected: [...] }, total, statuses }
export const listSavedJobs = () => unwrap(api.get('/api/saved-jobs'));
