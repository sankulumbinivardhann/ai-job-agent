import api, { API_ORIGIN, clearCsrfToken, unwrap } from './axios.js';

// Full-page navigation (not XHR): OAuth needs browser redirects.
export const googleLoginUrl = `${API_ORIGIN}/auth/google`;

export const getMe = () => unwrap(api.get('/api/auth/me', { skipAuthRedirect: true })).then((d) => d.user);

export async function logout() {
  await api.post('/api/auth/logout');
  clearCsrfToken(); // token was bound to the destroyed session
}
