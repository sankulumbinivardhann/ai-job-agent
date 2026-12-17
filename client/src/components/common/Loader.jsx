import styles from './Loader.module.scss';

export default function Loader({ label = 'Loading…', fullPage = false, inline = false }) {
  return (
    <div className={fullPage ? styles.fullPage : inline ? styles.inline : styles.block} role="status" aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      <span className={inline ? 'visually-hidden' : styles.label}>{label}</span>
    </div>
  );
}
