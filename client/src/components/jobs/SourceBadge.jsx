import { formatRelative } from '@/utils/formatters.js';
import { GENERIC_SOURCE_ICON, sourceIcon } from '@/utils/sourceIcon.js';
import styles from './SourceBadge.module.scss';

// "via LinkedIn · 2 days ago" with the platform's small icon.
export default function SourceBadge({ source, postedAt }) {
  const posted = formatRelative(postedAt);
  return (
    <span className={styles.badge}>
      <img
        src={sourceIcon(source)}
        alt=""
        width="16"
        height="16"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={(e) => {
          if (e.currentTarget.src !== GENERIC_SOURCE_ICON) e.currentTarget.src = GENERIC_SOURCE_ICON;
        }}
      />
      <span>
        via {source?.name || source?.domain || 'job board'}
        {posted && ` · ${posted}`}
      </span>
    </span>
  );
}
