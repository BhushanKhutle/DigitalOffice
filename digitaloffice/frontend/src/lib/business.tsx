import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Business } from './types';

const ACTIVE_KEY = 'do_active_business';

interface BusinessState {
  businesses: Business[];
  business: Business | null;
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

  return (
    <BusinessContext.Provider value={{ businesses, business, loading, setActive, refresh }}>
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
