import { formatSalary } from '@/utils/formatters.js';
import MatchBadge from './MatchBadge.jsx';
import SourceBadge from './SourceBadge.jsx';
import styles from './JobCard.module.scss';

// Compact card. The title button is the single interactive element; its hit area covers the card.
export default function JobCard({ job, onOpen }) {
  return (
    <article className={styles.card}>
      <div className={styles.top}>
        <h3 className={styles.role}>
          <button type="button" onClick={() => onOpen(job)} className={styles.open}>
            {job.role}
          </button>
        </h3>
        <MatchBadge score={job.match?.score} />
      </div>
      <p className={styles.company}>{job.company}</p>
      <p className={styles.meta}>
        <span>{job.location || 'Location not specified'}</span>
        <span className={job.salary ? styles.salary : styles.noSalary}>{formatSalary(job.salary)}</span>
      </p>
      <div className={styles.footer}>
        <SourceBadge source={job.source} postedAt={job.postedAt} />
      </div>
    </article>
  );
}
