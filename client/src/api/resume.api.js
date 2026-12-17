import api, { API_ORIGIN, unwrap } from './axios.js';

// Opened in a new tab; the server redirects to a short-lived signed link.
export const resumeFileUrl = `${API_ORIGIN}/api/resume/file`;

export const getResume = () => unwrap(api.get('/api/resume')).then((d) => d.resume);

export function uploadResume(file, { onProgress, signal } = {}) {
  const form = new FormData();
  form.append('resume', file);
  return unwrap(
    api.post('/api/resume', form, {
      signal,
      timeout: 120_000, // upload + PDF parsing + Gemini extraction
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    }),
  ).then((d) => d.resume);
}

export const updateProfile = (changes) => unwrap(api.patch('/api/resume/profile', changes)).then((d) => d.resume);

export const deleteResume = () => unwrap(api.delete('/api/resume'));
