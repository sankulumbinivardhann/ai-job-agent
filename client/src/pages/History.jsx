import { useCallback, useEffect, useState } from 'react';
import { deleteSearch, listSearches } from '@/api/search.api.js';
import { formatDate, formatRelative } from '@/utils/formatters.js';
import PageContainer from '@/components/layout/PageContainer.jsx';
import SearchStatus from '@/components/search/SearchStatus.jsx';
import Loader from '@/components/common/Loader.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import Button from '@/components/common/Button.jsx';
import styles from './History.module.scss';
import Icon from '@/components/common/Icon.jsx';

const PAGE_SIZE = 10;
const ACTIVE = ['queued', 'running'];

function SearchRow({ search, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const running = ACTIVE.includes(search.status);
  const label = `${search.input.role} in ${search.input.location}`;

  const remove = async () => {
    setDeleting(true);
    try {
      await onDelete(search);
    } catch {
      setDeleting(false);
    }
  };

  return (
    <li className={styles.row}>
      <div className={styles.main}>
        <div className={styles.titleRow}>
          <h2>
            {search.input.role} <span>· {search.input.location}</span>
          </h2>
          <SearchStatus status={search.status} />
        </div>
        <p className={styles.sub}>
          <time dateTime={search.createdAt} title={formatDate(search.createdAt)}>
            {formatRelative(search.createdAt)}
          </time>{' '}
          · {search.input.experienceYears} yrs experience
        </p>
        <dl className={styles.stats}>
          <div>
            <dt>Jobs</dt>
            <dd>{search.stats.found}</dd>
          </div>
          <div>
            <dt>Strong</dt>
            <dd>{search.stats.strongMatches}</dd>
          </div>
          <div>
            <dt>Duplicates removed</dt>
            <dd>{search.stats.duplicatesRemoved}</dd>
          </div>
          <div>
            <dt>Rounds</dt>
            <dd>{search.rounds}</dd>
          </div>
        </dl>
      </div>

      {confirming ? (
        <div className={styles.actions} role="group" aria-label={`Confirm deleting ${label}`}>
          <p className={styles.confirmText}>Delete this search and its jobs? Saved jobs are kept.</p>
          <Button variant="danger" size="sm" onClick={remove} isLoading={deleting}>
            Delete
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={deleting}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className={styles.actions}>
          {running ? (
            <Button size="sm" to={`/search/${search.id}`}>
              Watch live
            </Button>
          ) : (
            <Button size="sm" to={`/search/${search.id}/results`}>
              View results
            </Button>
          )}
          <Button variant="secondary" size="sm" to={`/search/${search.id}`}>
            Activity
          </Button>
          {!running && (
            <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} aria-label={`Delete search ${label}`}>
              Delete
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

// Past searches. Reopening one loads its saved jobs from MongoDB: no new API calls.
export default function History() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const result = await listSearches({ page, limit: PAGE_SIZE });
      // Deleting the last item of a page: step back a page
      if (!result.items.length && page > 1) {
        setPage((p) => p - 1);
        return;
      }
      setData(result);
      setStatus('ready');
    } catch (err) {
      setError(err);
      setStatus('error');
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const onDelete = async (search) => {
    setDeleteError(null);
    try {
      await deleteSearch(search.id);
      await load();
    } catch (err) {
      setDeleteError(err);
      throw err;
    }
  };

  let content;
  if (status === 'error') content = <ErrorMessage title="Couldn't load your searches" error={error} onRetry={load} />;
  else if (!data) content = <Loader label="Loading your searches…" />;
  else if (data.total === 0) {
    content = (
      <EmptyState icon={<Icon name="clock" />} title="No searches yet" description="Start a search from your dashboard." action={<Button to="/dashboard">Go to dashboard</Button>} />
    );
  } else {
    content = (
      <>
        <ul role="list" className={`${styles.list} ${status === 'loading' ? styles.refreshing : ''}`} aria-busy={status === 'loading'}>
          {data.items.map((search) => (
            <SearchRow key={search.id} search={search} onDelete={onDelete} />
          ))}
        </ul>
        {data.totalPages > 1 && (
          <nav className={styles.pagination} aria-label="Search history pages">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
              <Icon name="arrowLeft" size={16} /> Newer
            </Button>
            <span aria-current="page">
              Page {page} of {data.totalPages}
            </span>
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= data.totalPages}>
              Older <Icon name="arrowRight" size={16} />
            </Button>
          </nav>
        )}
      </>
    );
  }

  return (
    <PageContainer title="Search history" subtitle={data ? `${data.total} ${data.total === 1 ? 'search' : 'searches'}` : undefined}>
      {deleteError && (
        <div className={styles.alert}>
          <ErrorMessage title="Couldn't delete the search" error={deleteError} />
        </div>
      )}
      {content}
    </PageContainer>
  );
}
