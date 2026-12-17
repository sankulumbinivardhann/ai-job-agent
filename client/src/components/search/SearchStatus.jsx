import styles from './SearchStatus.module.scss';

const LABELS = {
  queued: 'Starting',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export default function SearchStatus({ status }) {
  return <span className={`${styles.pill} ${styles[status] ?? ''}`}>{LABELS[status] ?? status}</span>;
}
