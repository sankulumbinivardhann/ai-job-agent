import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { cancelSearch, getSearch } from '@/api/search.api.js';
import { useAgentStream } from '@/hooks/useAgentStream.js';
import PageContainer from '@/components/layout/PageContainer.jsx';
import AgentFeed from '@/components/search/AgentFeed.jsx';
import SearchStatus from '@/components/search/SearchStatus.jsx';
import Button from '@/components/common/Button.jsx';
import Loader from '@/components/common/Loader.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import styles from './SearchRun.module.scss';
import Icon from '@/components/common/Icon.jsx';

const ACTIVE = ['queued', 'running'];

// Live counters derived from the feed while the run is in progress.
function liveStats(steps) {
  let found = 0;
  let strong = 0;
  let round = 0;
  for (const step of steps) {
    if (step.type === 'score') {
      found += step.meta?.scored ?? 0;
      strong = step.meta?.strongTotal ?? strong;
    }
    if (step.type === 'plan') round = 1;
    if (step.type === 'retry') round = step.meta?.round ?? round + 1;
  }
  return { found, strong, round };
}

export default function SearchRun() {
  const { id } = useParams();
  const [search, setSearch] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const [showSteps, setShowSteps] = useState(false); // agent steps are hidden until the user opens them
  const { steps, connection, endStatus, reconnect } = useAgentStream(id);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      setSearch(await getSearch(id));
    } catch (err) {
      setLoadError(err);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh the final status, stats and summary once the stream ends.
  useEffect(() => {
    if (connection === 'ended') load();
  }, [connection, load]);

  const onCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelSearch(id);
    } catch (err) {
      setCancelError(err);
      setCancelling(false);
    }
  };

  if (loadError) {
    return (
      <PageContainer documentTitle="Search">
        {loadError.status === 404 ? (
          <EmptyState icon={<Icon name="search" />} title="Search not found" description="It may have been deleted." action={<Button to="/dashboard">Back to dashboard</Button>} />
        ) : (
          <ErrorMessage title="Couldn't load this search" error={loadError} onRetry={load} />
        )}
      </PageContainer>
    );
  }
  if (!search) return <Loader fullPage label="Loading search…" />;

  const status = connection === 'ended' && endStatus ? endStatus : search.status;
  const running = ACTIVE.includes(status) && connection !== 'ended';
  const finished = !running;
  const live = liveStats(steps);
  const stats = finished ? search.stats : { found: live.found, strongMatches: live.strong };

  return (
    <PageContainer
      title={search.input.role}
      documentTitle={`Search: ${search.input.role}`}
      subtitle={`${search.input.location} · ${search.input.experienceYears} years of experience`}
      actions={
        running ? (
          <Button variant="danger" onClick={onCancel} isLoading={cancelling}>
            Cancel search
          </Button>
        ) : (
          stats.found > 0 && <Button to={`/search/${id}/results`}>View {stats.found} results</Button>
        )
      }
    >
      <div className={styles.layout}>
        <section className={styles.card} aria-labelledby="feed-title">
          <div className={styles.cardHeader}>
            <h2 id="feed-title">
              <button
                type="button"
                className={styles.feedToggle}
                onClick={() => setShowSteps((open) => !open)}
                aria-expanded={showSteps}
                aria-controls="agent-feed"
              >
                Agent activity
                {steps.length > 0 && <span className={styles.stepCount}>{steps.length} steps</span>}
                <Icon name="chevronDown" size={18} className={`${styles.chevron} ${showSteps ? styles.chevronOpen : ''}`} />
              </button>
            </h2>
            <SearchStatus status={running ? 'running' : status} />
          </div>

          {running && (
            <div className={styles.progress} role="progressbar" aria-label="Search in progress" aria-busy="true">
              <span />
            </div>
          )}

          {connection === 'reconnecting' && <p className={styles.notice}>Connection lost, reconnecting…</p>}
          {connection === 'error' && (
            <ErrorMessage title="Live updates stopped" error="We couldn't connect to the live feed." onRetry={reconnect} />
          )}
          {cancelError && <ErrorMessage title="Couldn't cancel" error={cancelError} />}

          <div id="agent-feed" hidden={!showSteps}>
            <AgentFeed steps={steps} running={running && connection !== 'error'} />
          </div>
        </section>

        <aside className={styles.card} aria-labelledby="stats-title">
          <h2 id="stats-title">Progress</h2>
          <dl className={styles.stats}>
            <div>
              <dt>Jobs found</dt>
              <dd>{stats.found}</dd>
            </div>
            <div>
              <dt>Strong matches</dt>
              <dd>{stats.strongMatches}</dd>
            </div>
            <div>
              <dt>Search round</dt>
              <dd>{finished ? search.rounds : live.round} / 3</dd>
            </div>
            {finished && (
              <div>
                <dt>Duplicates removed</dt>
                <dd>{search.stats.duplicatesRemoved}</dd>
              </div>
            )}
          </dl>
          {finished && search.summary && (
            <div className={styles.summary}>
              <h3>Agent summary</h3>
              <p>{search.summary}</p>
            </div>
          )}
          {finished && search.error && <ErrorMessage title="Search failed" error={search.error} />}
          {finished && (
            <Button variant="secondary" to="/dashboard" fullWidth>
              New search
            </Button>
          )}
        </aside>
      </div>
    </PageContainer>
  );
}
