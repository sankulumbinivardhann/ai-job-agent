import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { getSearch } from '@/api/search.api.js';
import { getSearchJobs } from '@/api/jobs.api.js';
import { useJobFilters } from '@/hooks/useJobFilters.js';
import { formatDate } from '@/utils/formatters.js';
import PageContainer from '@/components/layout/PageContainer.jsx';
import FilterBar from '@/components/jobs/FilterBar.jsx';
import JobCard from '@/components/jobs/JobCard.jsx';
import JobDetailsPanel from '@/components/jobs/JobDetailsPanel.jsx';
import Loader from '@/components/common/Loader.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import Button from '@/components/common/Button.jsx';
import styles from './Results.module.scss';
import Icon from '@/components/common/Icon.jsx';

// Results come from MongoDB only: reopening a past search never calls the job API again.
export default function Results() {
  const { id } = useParams();
  const { filters, setFilters, resetFilters, isFiltered } = useJobFilters();
  const [search, setSearch] = useState(null);
  const [data, setData] = useState(null); // { jobs, count, total, locations }
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    getSearch(id)
      .then(setSearch)
      .catch(() => setSearch(null));
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    getSearchJobs(id, filters, { signal: controller.signal })
      .then((result) => {
        setData(result);
        setStatus('ready');
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err);
        setStatus('error');
      });
    return () => controller.abort();
  }, [id, filters, attempt]);

  // Keep the card list in sync with save/apply actions taken in the panel
  const onSavedChange = useCallback((jobId, saved) => {
    setData((d) => d && { ...d, jobs: d.jobs.map((j) => (j.id === jobId ? { ...j, saved } : j)) });
  }, []);

  const title = search ? `${search.input.role} jobs` : 'Results';
  const subtitle = search ? `${search.input.location} · searched ${formatDate(search.createdAt)}` : undefined;

  let content;
  if (status === 'error') {
    content =
      error?.status === 404 ? (
        <EmptyState icon={<Icon name="search" />} title="Search not found" description="It may have been deleted." action={<Button to="/dashboard">Back to dashboard</Button>} />
      ) : (
        <ErrorMessage title="Couldn't load jobs" error={error} onRetry={() => setAttempt((n) => n + 1)} />
      );
  } else if (!data) {
    content = <Loader label="Loading jobs…" />;
  } else if (data.total === 0) {
    content = (
      <EmptyState
        icon={<Icon name="briefcase" />}
        title="No jobs were found for this search"
        description="Try a broader role or a nearby larger city."
        action={<Button to="/dashboard">Start a new search</Button>}
      />
    );
  } else {
    content = (
      <>
        <FilterBar
          filters={filters}
          onChange={setFilters}
          onReset={resetFilters}
          isFiltered={isFiltered}
          locations={data.locations}
          count={data.count}
          total={data.total}
        />
        {data.jobs.length === 0 ? (
          <EmptyState
            icon={<Icon name="filter" />}
            title="No jobs match these filters"
            description="Lower the minimum match or clear the location."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Reset filters
              </Button>
            }
          />
        ) : (
          <ul role="list" className={`${styles.grid} ${status === 'loading' ? styles.refreshing : ''}`} aria-busy={status === 'loading'}>
            {data.jobs.map((job) => (
              <li key={job.id}>
                <JobCard job={job} onOpen={setSelected} />
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <PageContainer
      title={title}
      documentTitle={title}
      subtitle={subtitle}
      actions={
        <Button variant="secondary" to={`/search/${id}`}>
          Agent activity
        </Button>
      }
    >
      {search?.summary && (
        <p className={styles.summary}>
          {search.summary}
        </p>
      )}
      {content}
      {selected && <JobDetailsPanel job={selected} onClose={() => setSelected(null)} onSavedChange={onSavedChange} />}
      <p className={styles.back}>
        <Link to="/dashboard">Back to dashboard</Link>
      </p>
    </PageContainer>
  );
}
