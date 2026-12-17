import { useId, useState } from 'react';
import { formatDate, formatSalary } from '@/utils/formatters.js';
import MatchBadge from '@/components/jobs/MatchBadge.jsx';
import SourceBadge from '@/components/jobs/SourceBadge.jsx';
import Button from '@/components/common/Button.jsx';
import StatusSelect, { STATUS_LABELS } from './StatusSelect.jsx';
import styles from './StatusBoard.module.scss';

const COLUMN_HINTS = {
  saved: 'Jobs you want to apply to.',
  applied: 'Waiting to hear back.',
  interview: 'In the interview process.',
  rejected: 'Not this time.',
};

function NotesEditor({ item, onSave }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(item.notes);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await onSave(item, { notes: value });
      setEditing(false);
    } catch {
      // keep the editor open; the page shows the error
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className={styles.notes}>
        {item.notes && <p className={styles.noteText}>{item.notes}</p>}
        <button type="button" className={styles.linkButton} onClick={() => setEditing(true)}>
          {item.notes ? 'Edit note' : '+ Add note'}
        </button>
      </div>
    );
  }
  return (
    <div className={styles.notes}>
      <label htmlFor={id} className="visually-hidden">
        Note for {item.job.role} at {item.job.company}
      </label>
      <textarea id={id} value={value} onChange={(e) => setValue(e.target.value)} maxLength={2000} rows={3} autoFocus />
      <div className={styles.row}>
        <Button size="sm" onClick={save} isLoading={saving}>
          Save note
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setValue(item.notes);
            setEditing(false);
          }}
          disabled={saving}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** Four status columns. Moving a job = changing its status in the select. */
export default function StatusBoard({ groups, statuses, onUpdate, onRemove, onOpen, busyId }) {
  return (
    <div className={styles.board}>
      {statuses.map((status) => {
        const items = groups[status] ?? [];
        const headingId = `column-${status}`;
        return (
          <section key={status} className={`${styles.column} ${styles[status]}`} aria-labelledby={headingId}>
            <header className={styles.columnHeader}>
              <h2 id={headingId}>{STATUS_LABELS[status]}</h2>
              <span className={styles.count} aria-label={`${items.length} jobs`}>
                {items.length}
              </span>
            </header>
            {items.length === 0 ? (
              <p className={styles.emptyColumn}>{COLUMN_HINTS[status]}</p>
            ) : (
              <ul role="list" className={styles.cards}>
                {items.map((item) => (
                  <li key={item.id} className={styles.card}>
                    <div className={styles.cardTop}>
                      <h3>
                        <button type="button" className={styles.title} onClick={() => onOpen(item)}>
                          {item.job.role}
                        </button>
                      </h3>
                      <MatchBadge score={item.job.match.score} />
                    </div>
                    <p className={styles.company}>{item.job.company}</p>
                    <p className={styles.meta}>
                      {item.job.location || 'Location not specified'} · {formatSalary(item.job.salary)}
                    </p>
                    <SourceBadge source={item.job.source} postedAt={item.job.postedAt} />
                    {item.appliedAt && <p className={styles.appliedOn}>Applied {formatDate(item.appliedAt)}</p>}
                    <NotesEditor item={item} onSave={onUpdate} />
                    <div className={styles.actions}>
                      <StatusSelect
                        value={item.status}
                        onChange={(next) => onUpdate(item, { status: next }).catch(() => {})}
                        disabled={busyId === item.id}
                        jobLabel={`${item.job.role} at ${item.job.company}`}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onRemove(item)}
                        disabled={busyId === item.id}
                        aria-label={`Remove ${item.job.role} at ${item.job.company}`}
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
