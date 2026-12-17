import { useEffect } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth.js';
import { googleLoginUrl } from '@/api/auth.api.js';
import Loader from '@/components/common/Loader.jsx';
import LoginBackdrop from '@/components/layout/LoginBackdrop.jsx';
import styles from './Landing.module.scss';

// Set by the API when sign-in failed, or when a signed-in-only page was opened while signed out
const AUTH_NOTICES = {
  failed: "Sign-in didn't complete. Please try again.",
  required: 'Please sign in to continue.',
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// Sign-in screen: the dashboard sits behind frosted glass; only Google sign-in is offered.
export default function Landing() {
  const { status } = useAuth();
  const [params] = useSearchParams();
  const notice = AUTH_NOTICES[params.get('auth')];

  useEffect(() => {
    document.title = 'Sign in · JobAgent';
  }, []);

  if (status === 'loading') return <Loader fullPage />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;

  return (
    <div className={styles.screen}>
      <LoginBackdrop />
      <div className={styles.glass} aria-hidden="true" />

      <main id="main-content" className={styles.center}>
        <section className={styles.panel} aria-labelledby="app-name">
          <h1 id="app-name" className={styles.name}>
            JobAgent
          </h1>
          {notice && (
            <p className={styles.notice} role="alert">
              {notice}
            </p>
          )}
          <a href={googleLoginUrl} className={styles.google}>
            <GoogleIcon />
            Continue with Google
          </a>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>Signing in shares only your name, email address and profile photo. JobAgent never applies to jobs for you.</p>
        <p>&copy; {new Date().getFullYear()} JobAgent</p>
      </footer>
    </div>
  );
}
