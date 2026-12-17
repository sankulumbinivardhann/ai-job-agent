import { useId } from 'react';
import styles from './StatusSelect.module.scss';

export const STATUS_LABELS = { saved: 'Saved', applied: 'Applied', interview: 'Interview', rejected: 'Rejected' };

export default function StatusSelect({ value, onChange, disabled, jobLabel }) {
  const id = useId();
  return (
    <div className={styles.wrapper}>
      <label htmlFor={id} className="visually-hidden">
        Status for {jobLabel}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={`${styles.select} ${styles[value]}`}>
        {Object.entries(STATUS_LABELS).map(([status, label]) => (
          <option key={status} value={status}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
