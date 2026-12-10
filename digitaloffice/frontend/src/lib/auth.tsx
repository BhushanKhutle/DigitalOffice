import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStore } from './api';
import type { User } from './types';

interface AuthResponse {
  token: string;
  user: User;
}

export interface AuthConfig {
  googleClientId?: string;
  googleEnabled: boolean;
  devLoginEnabled: boolean;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  loginWithGoogle: (credential: string) => Promise<void>;
  devLogin: (email: string, name: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('do:unauthorized', onUnauthorized);
    return () => window.removeEventListener('do:unauthorized', onUnauthorized);
  }, []);

  const finish = (r: AuthResponse) => {
    tokenStore.set(r.token);
    setUser(r.user);
  };

  const loginWithGoogle = useCallback(async (credential: string) => {
    finish(await api<AuthResponse>('/auth/google', { method: 'POST', body: { credential } }));
  }, []);

  const devLogin = useCallback(async (email: string, name: string) => {
    finish(await api<AuthResponse>('/auth/dev-login', { method: 'POST', body: { email, name } }));
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem('do_active_business');
    setUser(null);
    (window as unknown as { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } })
      .google?.accounts?.id?.disableAutoSelect?.();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, loginWithGoogle, devLogin, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
