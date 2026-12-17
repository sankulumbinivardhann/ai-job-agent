import styles from './LoginBackdrop.module.scss';

const SKILLS = ['React', 'Node.js', 'MongoDB', 'Express', 'TypeScript', 'REST APIs', 'SCSS', 'Git'];
const SEARCHES = [
  ['Frontend Developer', 'Bengaluru', 'Completed', '14 jobs'],
  ['Full Stack Engineer', 'Pune', 'Completed', '9 jobs'],
  ['React Developer', 'Remote', 'Cancelled', '4 jobs'],
];
const JOBS = [
  ['Frontend Engineer', 'Northwind Labs', 92],
  ['UI Developer', 'Bluepeak Systems', 84],
  ['React Developer', 'Lumen Analytics', 77],
];

/**
 * A still picture of the dashboard, drawn behind the sign-in glass.
 * Purely decorative: hidden from assistive tech and not focusable or clickable (inert).
 */
export default function LoginBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true" inert>
      <div className={styles.nav}>
        <span className={styles.brand}>
          <img src="/favicon.svg" alt="" width="26" height="26" />
          JobAgent
        </span>
        <span className={`${styles.link} ${styles.active}`}>Dashboard</span>
        <span className={styles.link}>My jobs</span>
        <span className={styles.link}>History</span>
        <span className={styles.avatar}>A</span>
      </div>

      <div className={styles.page}>
        <div className={styles.heading}>
          <div className={styles.h1}>Good morning, Ananya</div>
          <div className={styles.sub}>Your resume is ready. Start a search when you are.</div>
        </div>

        <div className={styles.grid}>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Your resume</div>
            <div className={styles.file}>
              <span className={styles.fileIcon} />
              <div>
                <div className={styles.fileName}>ananya-resume.pdf</div>
                <div className={styles.muted}>3 years of experience</div>
              </div>
            </div>
            <div className={styles.chips}>
              {SKILLS.map((s) => (
                <span key={s} className={styles.chip}>
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className={styles.card}>
            <div className={styles.cardTitle}>New search</div>
            <div className={styles.label}>Role</div>
            <div className={styles.input}>Frontend Developer</div>
            <div className={styles.row}>
              <div>
                <div className={styles.label}>Location</div>
                <div className={styles.input}>Bengaluru</div>
              </div>
              <div>
                <div className={styles.label}>Experience</div>
                <div className={styles.input}>3 years</div>
              </div>
            </div>
            <div className={styles.button}>Find jobs</div>
          </div>

          <div className={`${styles.card} ${styles.wide}`}>
            <div className={styles.cardTitle}>Recent searches</div>
            {SEARCHES.map(([role, place, status, count]) => (
              <div key={role} className={styles.searchRow}>
                <span className={styles.role}>{role}</span>
                <span className={styles.muted}>{place}</span>
                <span className={status === 'Completed' ? styles.pillDone : styles.pill}>{status}</span>
                <span className={styles.muted}>{count}</span>
              </div>
            ))}
          </div>

          <div className={`${styles.card} ${styles.wide}`}>
            <div className={styles.cardTitle}>Top matches</div>
            <div className={styles.jobs}>
              {JOBS.map(([role, company, score]) => (
                <div key={role} className={styles.job}>
                  <div className={styles.role}>{role}</div>
                  <div className={styles.muted}>{company}</div>
                  <span className={styles.score}>{score}% match</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
