import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listSearches } from '@/api/search.api.js';
import { formatRelative } from '@/utils/formatters.js';
import Loader from '@/components/common/Loader.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import SearchStatus from './SearchStatus.jsx';
import styles from './RecentSearches.module.scss';
import Icon from '@/components/common/Icon.jsx';

export default function RecentSearches({ limit = 5 }) {
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, status: 'loading' }));
    listSearches({ limit })
      .then((data) => active && setState({ status: 'ready', items: data.items, error: null }))
      .catch((error) => active && setState({ status: 'error', items: [], error }));
    return () => {
      active = false;
    };
  }, [limit, attempt]);

  if (state.status === 'loading') return <Loader label="Loading recent searches…" />;
  if (state.status === 'error') {
    return <ErrorMessage title="Couldn't load searches" error={state.error} onRetry={() => setAttempt((n) => n + 1)} />;
  }
  if (!state.items.length) {
    return <EmptyState compact icon={<Icon name="clock" />} title="No searches yet" description="Your past searches will appear here." />;
  }

  return (
    <ul role="list" className={styles.list}>
      {state.items.map((s) => (
        <li key={s.id}>
          <Link to={`/search/${s.id}`} className={styles.item}>
            <div className={styles.main}>
              <p className={styles.title}>
                {s.input.role} <span>· {s.input.location}</span>
              </p>
              <p className={styles.sub}>
                {formatRelative(s.createdAt)} · {s.stats.found} jobs · {s.stats.strongMatches} strong
              </p>
            </div>
            <SearchStatus status={s.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
