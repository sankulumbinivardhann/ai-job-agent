// Single configured axios instance for the whole app.
// - Sends cookies (session) with every request.
// - Fetches the CSRF token once and attaches it to every mutating request.
// - Normalizes errors to ApiRequestError and reports 401s to the auth layer.
import axios from 'axios';

// In dev, requests are relative and go through the Vite proxy (same origin → cookies work).
export const API_ORIGIN = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_ORIGIN,
  withCredentials: true,
  timeout: 30_000,
  headers: { Accept: 'application/json' },
});

export class ApiRequestError extends Error {
  constructor({ message, code, status, details }) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

// ---- CSRF token (bound to the server session, so it is refreshed after login/logout) ----
let csrfToken = null;
let csrfRequest = null;

export async function getCsrfToken({ force = false } = {}) {
  if (csrfToken && !force) return csrfToken;
  if (!csrfRequest) {
    csrfRequest = api
      .get('/api/csrf-token', { skipAuthRedirect: true })
      .then((res) => {
        csrfToken = res.data.data.csrfToken;
        return csrfToken;
      })
      .finally(() => {
        csrfRequest = null;
      });
  }
  return csrfRequest;
}

export function clearCsrfToken() {
  csrfToken = null;
}

// ---- 401 handling: AuthContext registers what to do (clear user + go to Landing) ----
let unauthorizedHandler = null;
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

api.interceptors.request.use(async (config) => {
  if (MUTATING_METHODS.has(config.method?.toLowerCase())) {
    config.headers.set('X-CSRF-Token', await getCsrfToken());
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error;
    const status = response?.status;
    const body = response?.data?.error;

    // Token missing/stale (e.g. session changed at login): refresh once and retry.
    if (status === 403 && body?.code === 'CSRF_INVALID' && config && !config._csrfRetried) {
      config._csrfRetried = true;
      await getCsrfToken({ force: true });
      return api(config);
    }

    if (status === 401 && !config?.skipAuthRedirect) {
      clearCsrfToken();
      unauthorizedHandler?.();
    }

    if (axios.isCancel(error)) return Promise.reject(error);

    return Promise.reject(
      new ApiRequestError({
        status: status ?? 0,
        code: body?.code ?? (response ? 'HTTP_ERROR' : 'NETWORK_ERROR'),
        message:
          body?.message ??
          (response ? 'Something went wrong. Please try again.' : 'Cannot reach the server. Check your connection.'),
        details: body?.details,
      }),
    );
  },
);

// Unwraps the API's { success, data } envelope.
export const unwrap = (promise) => promise.then((res) => res.data.data);

export default api;
