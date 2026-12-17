import { useCallback, useEffect, useState } from 'react';
import { searchStreamUrl } from '@/api/search.api.js';

/**
 * Subscribes to a search's live feed (SSE). The server replays stored steps first, so this
 * also works after a page refresh. EventSource reconnects by itself (sending Last-Event-ID);
 * steps are de-duplicated by `seq`.
 *
 * connection: 'connecting' | 'live' | 'reconnecting' | 'ended' | 'error'
 */
export function useAgentStream(searchId) {
  const [steps, setSteps] = useState([]);
  const [connection, setConnection] = useState('connecting');
  const [endStatus, setEndStatus] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!searchId) return undefined;
    setSteps([]);
    setEndStatus(null);
    setConnection('connecting');

    const source = new EventSource(searchStreamUrl(searchId), { withCredentials: true });

    source.addEventListener('open', () => setConnection('live'));
    source.addEventListener('step', (event) => {
      const step = JSON.parse(event.data);
      setSteps((prev) => (prev.some((s) => s.seq === step.seq) ? prev : [...prev, step].sort((a, b) => a.seq - b.seq)));
    });
    source.addEventListener('end', (event) => {
      setEndStatus(JSON.parse(event.data).status);
      setConnection('ended');
      source.close(); // stop EventSource from reconnecting to a finished run
    });
    source.onerror = () => {
      setConnection(source.readyState === EventSource.CLOSED ? 'error' : 'reconnecting');
    };

    return () => source.close();
  }, [searchId, attempt]);

  const reconnect = useCallback(() => setAttempt((n) => n + 1), []);

  return { steps, connection, endStatus, reconnect };
}
