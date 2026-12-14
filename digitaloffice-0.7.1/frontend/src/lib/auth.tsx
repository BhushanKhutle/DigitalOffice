import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStore } from './api';
import type { User } from './types';

export interface AuthResponse {
  token: string;
  user: User;
}

export interface AuthConfig {
  googleClientId?: string;
  googleEnabled: boolean;
  devLoginEnabled: boolean;
  passwordLogin?: boolean;
  registrationEnabled?: boolean;
  /** SMTP configured on the server (verification / reset emails are really sent) */
  emailSending?: boolean;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (loginId: string, password: string) => Promise<User>;
  register: (email: string, password: string, name: string) => Promise<User>;
  loginWithGoogle: (credential: string) => Promise<void>;
  devLogin: (email: string, name: string) => Promise<void>;
  /** Store a new session (e.g. after a password change, which ends the old one). */
  applySession: (r: AuthResponse) => void;
  /** Reload the current user (e.g. after verifying the email). */
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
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

  const applySession = useCallback((r: AuthResponse) => {
    tokenStore.set(r.token);
    setUser(r.user);
  }, []);

  const login = useCallback(async (loginId: string, password: string) => {
    const r = await api<AuthResponse>('/auth/login', { method: 'POST', body: { loginId, password } });
    applySession(r);
    return r.user;
  }, [applySession]);

  const register = useCallback(async (email: string, password: string, name: string) => {
    const r = await api<AuthResponse>('/auth/register', { method: 'POST', body: { email, password, name } });
    applySession(r);
    return r.user;
  }, [applySession]);

  const loginWithGoogle = useCallback(async (credential: string) => {
    applySession(await api<AuthResponse>('/auth/google', { method: 'POST', body: { credential } }));
  }, [applySession]);

  const devLogin = useCallback(async (email: string, name: string) => {
    applySession(await api<AuthResponse>('/auth/dev-login', { method: 'POST', body: { email, name } }));
  }, [applySession]);

  const refreshUser = useCallback(async () => {
    if (!tokenStore.get()) return;
    setUser(await api<User>('/auth/me'));
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem('do_active_business');
    setUser(null);
    (window as unknown as { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } })
      .google?.accounts?.id?.disableAutoSelect?.();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, loginWithGoogle, devLogin, applySession, refreshUser, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
