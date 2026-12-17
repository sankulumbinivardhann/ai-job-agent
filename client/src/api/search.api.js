import api, { API_ORIGIN, unwrap } from './axios.js';

export const searchStreamUrl = (id) => `${API_ORIGIN}/api/searches/${encodeURIComponent(id)}/stream`;

export const startSearch = (input) => unwrap(api.post('/api/searches', input)).then((d) => d.searchId);
export const listSearches = ({ page = 1, limit = 10 } = {}) => unwrap(api.get('/api/searches', { params: { page, limit } }));
export const getSearch = (id) => unwrap(api.get(`/api/searches/${encodeURIComponent(id)}`)).then((d) => d.search);
export const cancelSearch = (id) => unwrap(api.post(`/api/searches/${encodeURIComponent(id)}/cancel`));
export const deleteSearch = (id) => unwrap(api.delete(`/api/searches/${encodeURIComponent(id)}`));
