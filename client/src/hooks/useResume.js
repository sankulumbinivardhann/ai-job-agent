import { useCallback, useEffect, useState } from 'react';
import { getResume } from '@/api/resume.api.js';

// Loads the active resume. status: 'loading' | 'ready' | 'error'
export function useResume() {
  const [resume, setResume] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      setResume(await getResume());
      setStatus('ready');
    } catch (err) {
      setError(err);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { resume, setResume, status, error, reload };
}
