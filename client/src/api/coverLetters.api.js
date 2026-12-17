import api, { API_ORIGIN, unwrap } from './axios.js';

const path = (id) => `/api/cover-letters/${encodeURIComponent(id)}`;

export const generateCoverLetter = (jobId) =>
  unwrap(api.post(`/api/jobs/${encodeURIComponent(jobId)}/cover-letter`, {})).then((d) => d.coverLetter);

export const getCoverLetter = (id) => unwrap(api.get(path(id))).then((d) => d.coverLetter);

export const updateCoverLetter = (id, content) => unwrap(api.patch(path(id), { content })).then((d) => d.coverLetter);

// Fails with code DOCS_NOT_CONNECTED until the user grants Docs access (see docsConnectUrl)
export const exportCoverLetter = (id) => unwrap(api.post(`${path(id)}/export`)).then((d) => d.coverLetter);

// Full-page redirect to Google's consent screen; Google sends the user back to this letter
export const docsConnectUrl = (letterId) => `${API_ORIGIN}/auth/google/docs?letter=${encodeURIComponent(letterId)}`;

export const disconnectDocs = () => unwrap(api.post('/api/auth/docs/disconnect'));
