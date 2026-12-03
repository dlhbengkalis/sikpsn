import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { Bootstrap } from '../lib/types';

interface AuthContextValue {
  loading: boolean;
  boot: Bootstrap | null;
  login: (email: string, password: string) => Promise<void>;
  loginLive: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [boot, setBoot] = useState<Bootstrap | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<Bootstrap>('/api/bootstrap');
      setBoot(data);
    } catch {
      setBoot(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUnauthorized = () => setBoot(null);
    window.addEventListener('sikpsn:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sikpsn:unauthorized', onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    await api.post('/api/auth/login', { email, password });
    const data = await api.get<Bootstrap>('/api/bootstrap');
    setBoot(data);
  }, []);

  const loginLive = useCallback(async (email: string, password: string) => {
    await api.post('/api/live/login', { email, password });
    const data = await api.get<Bootstrap>('/api/bootstrap');
    setBoot(data);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } finally {
      setBoot(null);
    }
  }, []);

  const value = useMemo(() => ({ loading, boot, login, loginLive, logout, refresh }), [loading, boot, login, loginLive, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
