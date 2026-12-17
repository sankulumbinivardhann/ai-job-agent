import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import * as authApi from '@/api/auth.api.js';
import { setUnauthorizedHandler } from '@/api/axios.js';

export const AuthContext = createContext(null);

// status: 'loading' | 'authenticated' | 'unauthenticated'
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  const navigate = useNavigate();

  const clearAuth = useCallback(() => {
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const me = await authApi.getMe();
      setUser(me);
      setStatus('authenticated');
      return me;
    } catch {
      clearAuth();
      return null;
    }
  }, [clearAuth]);

  // Load the session user once on start
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Any 401 from the API (expired session) → clear auth and go to Landing
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuth();
      navigate('/', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [clearAuth, navigate]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearAuth();
      navigate('/', { replace: true });
    }
  }, [clearAuth, navigate]);

  const value = useMemo(
    () => ({ user, status, isAuthenticated: status === 'authenticated', refreshUser, setUser, logout }),
    [user, status, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
