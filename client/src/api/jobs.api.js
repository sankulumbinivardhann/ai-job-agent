import api, { unwrap } from './axios.js';

// filters: { minScore, location, hasSalary, sort }
export function getSearchJobs(searchId, filters = {}, { signal } = {}) {
  const params = {
    minScore: filters.minScore || undefined,
    location: filters.location?.trim() || undefined,
    hasSalary: filters.hasSalary ? 'true' : undefined,
    sort: filters.sort && filters.sort !== 'score' ? filters.sort : undefined,
  };
  return unwrap(api.get(`/api/searches/${encodeURIComponent(searchId)}/jobs`, { params, signal }));
}

export const getJob = (id) => unwrap(api.get(`/api/jobs/${encodeURIComponent(id)}`)).then((d) => d.job);
