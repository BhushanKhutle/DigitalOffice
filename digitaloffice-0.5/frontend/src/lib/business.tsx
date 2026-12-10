import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Business } from './types';

const ACTIVE_KEY = 'do_active_business';

export type Role = 'OWNER' | 'ADMIN' | 'STAFF';

interface BusinessState {
  businesses: Business[];
  business: Business | null;
  /** Current user's role in the active business (null while loading). UI hint only - the server enforces it. */
  role: Role | null;
  /** OWNER or ADMIN */
  isManager: boolean;
  loading: boolean;
  setActive: (id: number) => void;
  refresh: () => Promise<Business[]>;
}

const BusinessContext = createContext<BusinessState | null>(null);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeId, setActiveId] = useState<number | null>(() => {
    const v = localStorage.getItem(ACTIVE_KEY);
    return v ? Number(v) : null;
  });
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const list = await api<Business[]>('/businesses');
    setBusinesses(list);
    setLoading(false);
    return list;
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoading(false));
  }, [refresh]);

  const setActive = useCallback((id: number) => {
    localStorage.setItem(ACTIVE_KEY, String(id));
    setActiveId(id);
  }, []);

  const business = businesses.find((b) => b.id === activeId) ?? businesses[0] ?? null;

  useEffect(() => {
    setRole(null);
    if (!business) return;
    api<{ role: Role }>(`/businesses/${business.id}/members/me`)
      .then((r) => setRole(r.role))
      .catch(() => setRole('STAFF'));
  }, [business?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <BusinessContext.Provider
      value={{ businesses, business, role, isManager: role === 'OWNER' || role === 'ADMIN', loading, setActive, refresh }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness(): BusinessState {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider');
  return ctx;
}

/** Convenience: API path prefix for the active business. */
export function useBizPath(): (path: string) => string {
  const { business } = useBusiness();
  return (path: string) => `/businesses/${business?.id}${path}`;
}
