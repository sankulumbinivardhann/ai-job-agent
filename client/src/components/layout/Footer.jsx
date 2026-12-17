import styles from './Footer.module.scss';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <p>
        JobAgent finds and ranks openings for you. It never applies on your behalf: you always apply on the original job
        page.
      </p>
      <p>© {new Date().getFullYear()} JobAgent</p>
    </footer>
  );
}
