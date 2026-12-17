import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth.js';
import Loader from '@/components/common/Loader.jsx';

// Layout route: renders children only for signed-in users, otherwise sends them to Landing.
export default function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <Loader fullPage label="Checking your session…" />;
  if (status !== 'authenticated') return <Navigate to="/" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
