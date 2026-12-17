import { useCallback, useEffect, useState } from 'react';
import { listSavedJobs, unsaveJob, updateSavedJob } from '@/api/savedJobs.api.js';
import PageContainer from '@/components/layout/PageContainer.jsx';
import StatusBoard from '@/components/savedJobs/StatusBoard.jsx';
import JobDetailsPanel from '@/components/jobs/JobDetailsPanel.jsx';
import Loader from '@/components/common/Loader.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import Button from '@/components/common/Button.jsx';
import styles from './MyJobs.module.scss';
import Icon from '@/components/common/Icon.jsx';

// Moves/updates one item across the status groups without refetching.
function applyChange(data, itemId, change) {
  let moved = null;
  const groups = Object.fromEntries(
    Object.entries(data.groups).map(([status, items]) => [
      status,
      items.filter((item) => {
        if (item.id !== itemId) return true;
        moved = change ? { ...item, ...change } : null;
        return false;
      }),
    ]),
  );
  if (moved) groups[moved.status] = [moved, ...groups[moved.status]];
  const total = Object.values(groups).reduce((n, list) => n + list.length, 0);
  return { ...data, groups, total };
}

export default function MyJobs() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setData(await listSavedJobs());
      setStatus('ready');
    } catch (err) {
      setError(err);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Optimistic update, rolled back if the request fails
  const onUpdate = async (item, changes) => {
    const before = data;
    setBusyId(item.id);
    setActionError(null);
    setData((d) => applyChange(d, item.id, changes));
    try {
      const saved = await updateSavedJob(item.id, changes);
      setData((d) => applyChange(d, item.id, { status: saved.status, notes: saved.notes, appliedAt: saved.appliedAt }));
    } catch (err) {
      setData(before);
      setActionError(err);
      throw err;
    } finally {
      setBusyId(null);
    }
  };

  const onRemove = async (item) => {
    const before = data;
    setBusyId(item.id);
    setActionError(null);
    setData((d) => applyChange(d, item.id, null));
    try {
      await unsaveJob(item.id);
    } catch (err) {
      setData(before);
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  };

  // Changes made inside the details panel (unsave / mark applied)
  const onPanelSavedChange = (_jobId, saved) => {
    const itemId = selected?.savedId;
    if (!itemId) return;
    setData((d) => applyChange(d, itemId, saved ? { status: saved.status, appliedAt: saved.appliedAt } : null));
  };

  let content;
  if (status === 'loading' && !data) content = <Loader label="Loading your jobs…" />;
  else if (status === 'error') content = <ErrorMessage title="Couldn't load your jobs" error={error} onRetry={load} />;
  else if (data.total === 0) {
    content = (
      <EmptyState
        icon={<Icon name="bookmark" />}
        title="No saved jobs yet"
        description="Open a job from your search results and press Save to track it here."
        action={<Button to="/history">See your searches</Button>}
      />
    );
  } else {
    content = (
      <StatusBoard
        groups={data.groups}
        statuses={data.statuses}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onOpen={(item) => setSelected({ ...item.job, savedId: item.id })}
        busyId={busyId}
      />
    );
  }

  return (
    <PageContainer title="My jobs" subtitle="Track where you are with every application." wide>
      {actionError && (
        <div className={styles.alert}>
          <ErrorMessage title="Couldn't update that job" error={actionError} />
        </div>
      )}
      {content}
      {selected && <JobDetailsPanel job={selected} onClose={() => setSelected(null)} onSavedChange={onPanelSavedChange} />}
    </PageContainer>
  );
}
