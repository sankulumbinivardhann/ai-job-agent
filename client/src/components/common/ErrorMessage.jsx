import Button from './Button.jsx';
import styles from './ErrorMessage.module.scss';

// Accepts an Error/ApiRequestError or a string.
export default function ErrorMessage({ error, title = 'Something went wrong', onRetry, children }) {
  const message = typeof error === 'string' ? error : error?.message;
  return (
    <div className={styles.error} role="alert">
      <div>
        <p className={styles.title}>{title}</p>
        {message && <p className={styles.message}>{message}</p>}
        {children && <div className={styles.extra}>{children}</div>}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
