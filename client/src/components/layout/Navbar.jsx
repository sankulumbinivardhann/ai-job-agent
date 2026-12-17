import { useEffect, useId, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth.js';
import { googleLoginUrl } from '@/api/auth.api.js';
import Button from '@/components/common/Button.jsx';
import styles from './Navbar.module.scss';
import Icon from '@/components/common/Icon.jsx';

const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/my-jobs', label: 'My jobs' },
  { to: '/history', label: 'History' },
];

const linkClass = ({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link);

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const location = useLocation();

  // Close the mobile menu on navigation and on Esc
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const avatar = user?.avatar ? (
    // Google avatar URLs reject requests that carry a referrer
    <img src={user.avatar} alt="" className={styles.avatar} referrerPolicy="no-referrer" width="32" height="32" />
  ) : (
    <span className={styles.avatarFallback} aria-hidden="true">
      {user?.name?.[0]?.toUpperCase() ?? '?'}
    </span>
  );

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link to={isAuthenticated ? '/dashboard' : '/'} className={styles.brand}>
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span>JobAgent</span>
        </Link>

        {isAuthenticated && (
          <nav aria-label="Main" className={styles.nav}>
            <ul role="list">
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <NavLink to={link.to} className={linkClass}>
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className={styles.actions}>
          {isAuthenticated ? (
            <>
              <div className={styles.user}>
                {avatar}
                <span className={styles.name}>{user?.name}</span>
              </div>
              <Button variant="ghost" size="sm" onClick={handleLogout} isLoading={loggingOut} className={styles.desktopOnly}>
                Sign out
              </Button>
              <button
                type="button"
                className={styles.menuButton}
                aria-expanded={menuOpen}
                aria-controls={menuId}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <Icon name={menuOpen ? 'close' : 'menu'} />
              </button>
            </>
          ) : (
            <Button href={googleLoginUrl} size="sm">
              Sign in
            </Button>
          )}
        </div>
      </div>

      {isAuthenticated && menuOpen && (
        <nav id={menuId} aria-label="Mobile" className={styles.mobileMenu}>
          <ul role="list">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} className={linkClass}>
                  {link.label}
                </NavLink>
              </li>
            ))}
            <li>
              <button type="button" className={styles.link} onClick={handleLogout} disabled={loggingOut}>
                Sign out
              </button>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
