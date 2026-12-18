// DIGITALOFFICE_STAGE4_LIST_RENDERING_V1
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Business } from './types';

const ACTIVE_KEY = 'do_active_business';

export type Role = 'OWNER' | 'ADMIN' | 'STAFF';

interface MeResponse {
  role: Role;
  canViewFinancials: boolean;
  staffCanViewFinancials: boolean;
}

interface BusinessState {
  businesses: Business[];
  business: Business | null;
  /** Current user's role in the active business (null while loading). UI hint only - the server enforces it. */
  role: Role | null;
  /** OWNER or ADMIN */
  isManager: boolean;
  isOwner: boolean;
  /** Reports, profit, purchases, supplier balances, cost prices. Managers always; staff only if the owner allowed it. */
  canViewFinancials: boolean;
  /** Owner setting (shown on the Team page). */
  staffCanViewFinancials: boolean;
  loading: boolean;
  setActive: (id: number) => void;
  refresh: () => Promise<Business[]>;
  refreshRole: () => void;
}

const BusinessContext = createContext<BusinessState | null>(null);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeId, setActiveId] = useState<number | null>(() => {
    const v = localStorage.getItem(ACTIVE_KEY);
    return v ? Number(v) : null;
  });
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleTick, setRoleTick] = useState(0);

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
    let active = true;
    setMe(null);
    if (!business) return () => { active = false; };
    api<MeResponse>(`/businesses/${business.id}/members/me`)
      .then((result) => { if (active) setMe(result); })
      .catch(() => {
        if (active) setMe({ role: 'STAFF', canViewFinancials: false, staffCanViewFinancials: false });
      });
    return () => { active = false; };
  }, [business?.id, roleTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const role = me?.role ?? null;
  return (
    <BusinessContext.Provider
      value={{
        businesses, business, role,
        isManager: role === 'OWNER' || role === 'ADMIN',
        isOwner: role === 'OWNER',
        canViewFinancials: me?.canViewFinancials ?? false,
        staffCanViewFinancials: me?.staffCanViewFinancials ?? false,
        loading, setActive, refresh,
        refreshRole: () => setRoleTick((t) => t + 1),
      }}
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
