import styles from './EmptyState.module.scss';

export default function EmptyState({ icon, title, description, action, compact = false }) {
  return (
    <div className={compact ? `${styles.empty} ${styles.compact}` : styles.empty}>
      {icon && (
        <div className={styles.icon} aria-hidden="true">
          {icon}
        </div>
      )}
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
