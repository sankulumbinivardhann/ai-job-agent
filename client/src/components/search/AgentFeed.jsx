import styles from './AgentFeed.module.scss';
import Icon from '@/components/common/Icon.jsx';

const ICONS = { plan: 'plan', search: 'search', dedupe: 'dedupe', score: 'score', retry: 'retry', done: 'check', error: 'alert' };
const LABELS = { plan: 'Plan', search: 'Search', dedupe: 'Duplicates', score: 'Scoring', retry: 'Retry', done: 'Done', error: 'Error' };

const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });

/** Live list of agent steps. New steps are announced politely to screen readers. */
export default function AgentFeed({ steps, running }) {
  return (
    <div className={styles.feed}>
      <ol role="list" className={styles.list} aria-live="polite" aria-relevant="additions" aria-label="Agent activity">
        {steps.map((step) => (
          <li key={step.seq} className={`${styles.step} ${styles[step.type] ?? ''}`}>
            <span className={styles.icon} aria-hidden="true">
              <Icon name={ICONS[step.type] ?? 'plan'} size={16} />
            </span>
            <div className={styles.body}>
              <p className={styles.message}>
                <span className="visually-hidden">{LABELS[step.type]}: </span>
                {step.message}
              </p>
              {step.type === 'plan' && step.meta?.queries?.length > 0 && (
                <ul role="list" className={styles.queries} aria-label="Planned queries">
                  {step.meta.queries.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              )}
              {step.meta?.server && (
                <p className={styles.meta}>
                  {step.meta.tool} on the {step.meta.server} MCP server
                </p>
              )}
            </div>
            <time className={styles.time} dateTime={step.at}>
              {step.at ? timeFormatter.format(new Date(step.at)) : ''}
            </time>
          </li>
        ))}
        {running && (
          <li className={`${styles.step} ${styles.pending}`} aria-hidden="true">
            <span className={styles.spinner} />
            <p className={styles.message}>{steps.length ? 'Working…' : 'Planning searches from your resume…'}</p>
          </li>
        )}
      </ol>
    </div>
  );
}
