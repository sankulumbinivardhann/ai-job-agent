import { useEffect } from 'react';
import styles from './PageContainer.module.scss';

// Main landmark for every page. Sets the document title and renders an optional page header.
export default function PageContainer({ title, subtitle, actions, documentTitle, children, wide = false }) {
  useEffect(() => {
    const t = documentTitle ?? title;
    document.title = t ? `${t} · JobAgent` : 'JobAgent: AI job search';
  }, [documentTitle, title]);

  return (
    <main id="main-content" tabIndex={-1} className={wide ? `${styles.main} ${styles.wide}` : styles.main}>
      {(title || actions) && (
        <div className={styles.header}>
          <div>
            {title && <h1>{title}</h1>}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {children}
    </main>
  );
}
