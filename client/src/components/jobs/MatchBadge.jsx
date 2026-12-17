import { matchTier } from '@/utils/formatters.js';
import styles from './MatchBadge.module.scss';

// Green ≥ 80, yellow 60–79, gray < 60.
export default function MatchBadge({ score = 0, size = 'md' }) {
  const value = Math.round(score);
  return (
    <span className={`${styles.badge} ${styles[matchTier(value)]} ${styles[size]}`} aria-label={`Match score ${value} out of 100`}>
      <span aria-hidden="true">{value}%</span>
      <span className={styles.label} aria-hidden="true">
        match
      </span>
    </span>
  );
}
