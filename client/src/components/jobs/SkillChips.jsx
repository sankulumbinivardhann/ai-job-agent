import styles from './SkillChips.module.scss';
import Icon from '@/components/common/Icon.jsx';

// variant "matched" (check icon) or "missing" (minus icon). The icon is decorative; the list label says which.
export default function SkillChips({ skills, variant, label }) {
  if (!skills?.length) return null;
  return (
    <ul role="list" className={styles.chips} aria-label={label}>
      {skills.map((skill) => (
        <li key={skill} className={`${styles.chip} ${styles[variant]}`}>
          <Icon name={variant === 'matched' ? 'check' : 'minus'} size={14} />
          {skill}
        </li>
      ))}
    </ul>
  );
}
