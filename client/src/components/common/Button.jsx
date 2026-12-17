import { Link } from 'react-router';
import styles from './Button.module.scss';

const cx = (...classes) => classes.filter(Boolean).join(' ');

/**
 * Button that can also render as an internal link (`to`) or external link (`href`).
 * variant: primary | secondary | ghost | danger    size: sm | md | lg
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  isLoading = false,
  icon,
  to,
  href,
  type = 'button',
  className,
  children,
  disabled,
  ...rest
}) {
  const classes = cx(styles.button, styles[variant], styles[size], fullWidth && styles.fullWidth, className);
  const content = (
    <>
      {isLoading ? <span className={styles.spinner} aria-hidden="true" /> : icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes} {...rest}>
        {content}
      </a>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled || isLoading} aria-busy={isLoading || undefined} {...rest}>
      {content}
    </button>
  );
}
