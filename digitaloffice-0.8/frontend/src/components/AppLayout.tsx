import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useBusiness } from '../lib/business';
import { ErrorBoundary } from './ErrorBoundary';
import { Icon, type IconName } from './icons';
import { focusRing, Logo, Spinner } from './ui';
import { VerifyEmailBanner } from './VerifyEmailBanner';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  /** OWNER/ADMIN only */
  manager?: boolean;
  /** OWNER only */
  owner?: boolean;
  /** needs financial permission */
  financial?: boolean;
}

const sections: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [{ to: '/app', label: 'Dashboard', icon: 'home', end: true }],
  },
  {
    title: 'Office',
    items: [
      { to: '/app/files', label: 'My Files', icon: 'folder' },
      { to: '/sheet', label: 'Sheet', icon: 'sheet' },
      { to: '/writer', label: 'Writer', icon: 'doc' },
      { to: '/pdf', label: 'PDF', icon: 'pdf' },
    ],
  },
  {
    title: 'Sales',
    items: [
      { to: '/app/pos', label: 'POS Terminal', icon: 'cart' },
      { to: '/app/pos-admin', label: 'POS Administration', icon: 'users', manager: true },
      { to: '/app/pos-reports', label: 'POS Reports', icon: 'chart' },
      { to: '/app/invoices', label: 'GST Invoices', icon: 'invoice' },
      { to: '/app/quotations', label: 'Quotations', icon: 'quote' },
      { to: '/app/reminders', label: 'Payment Reminders', icon: 'bell' },
      { to: '/app/customers', label: 'Customers', icon: 'users' },
    ],
  },
  {
    title: 'Purchases & Stock',
    items: [
      { to: '/app/purchases', label: 'Purchases', icon: 'cart', financial: true },
      { to: '/app/suppliers', label: 'Suppliers', icon: 'truck' },
      { to: '/app/products', label: 'Products & Stock', icon: 'box' },
    ],
  },
  {
    title: 'Accounts',
    items: [
      { to: '/app/finance', label: 'Sales & Expenses', icon: 'wallet' },
      { to: '/app/reports', label: 'Reports', icon: 'chart', financial: true },
    ],
  },
  {
    title: 'People',
    items: [
      { to: '/app/employees', label: 'Employees', icon: 'id', manager: true },
      { to: '/app/attendance', label: 'Attendance', icon: 'calendar' },
      { to: '/app/salary', label: 'Salary', icon: 'cash', manager: true },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/app/business', label: 'Business Profile', icon: 'building' },
      { to: '/app/team', label: 'Team', icon: 'users' },
      { to: '/app/audit-logs', label: 'Audit Log', icon: 'inbox', owner: true },
      { to: '/app/account', label: 'My account', icon: 'user' },
      { to: '/app/subscription', label: 'Subscription', icon: 'card' },
    ],
  },
];

const COLLAPSED_KEY = 'do_nav_collapsed';

export function AppLayout() {
  const { user, logout } = useAuth();
  const { business, businesses, setActive, loading, isManager, role, canViewFinancials } = useBusiness();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]'); } catch { return []; }
  });

  // UI hiding only; the backend enforces the same rules (403).
  const visible = (i: NavItem) => (!i.manager || isManager) && (!i.financial || canViewFinancials) && (!i.owner || role === 'OWNER');
  const navSections = sections.map((s) => ({ ...s, items: s.items.filter(visible) })).filter((s) => s.items.length > 0);

  // Close the mobile drawer on navigation and on Escape; lock page scroll while open.
  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [drawer]);

  const toggleSection = (title: string) => setCollapsed((c) => {
    const next = c.includes(title) ? c.filter((t) => t !== title) : [...c, title];
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
    return next;
  });

  if (loading) return <Spinner />;
  const needsProfile = businesses.length === 0 && location.pathname !== '/app/business';
  if (needsProfile) return <Navigate to="/app/business" replace />;

  const isActive = (i: NavItem) => (i.end ? location.pathname === i.to : location.pathname === i.to || location.pathname.startsWith(`${i.to}/`));

  /** Shared by the desktop sidebar and the mobile drawer. */
  const sidebar = (
    <>
      <div className="flex items-center justify-between px-4 py-4">
        <Link to="/" className={`rounded-md ${focusRing}`}><Logo /></Link>
        <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu"
          className={`rounded-md p-1.5 text-slate-500 hover:bg-slate-100 md:hidden ${focusRing}`}>
          <Icon name="close" className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pb-2">
        {businesses.length > 1 ? (
          <label className="block">
            <span className="sr-only">Active business</span>
            <select
              className={`min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm ${focusRing}`}
              value={business?.id}
              onChange={(e) => setActive(Number(e.target.value))}
            >
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        ) : business ? (
          <div className="truncate rounded-md bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700" title={business.name}>{business.name}</div>
        ) : null}
        {role && (
          <div className="mt-1.5 px-1 text-[11px] text-slate-400">
            Signed in as <span className="font-medium text-slate-500">{role.charAt(0) + role.slice(1).toLowerCase()}</span>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-4" aria-label="Main">
        {navSections.map((s) => {
          const hasActive = s.items.some(isActive);
          const open = hasActive || !collapsed.includes(s.title);
          const single = s.items.length === 1; // "Workspace" has only Dashboard: no collapse toggle
          return (
            <div key={s.title} className="mt-3">
              {single ? (
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.title}</div>
              ) : (
                <button type="button" onClick={() => toggleSection(s.title)} aria-expanded={open}
                  className={`flex min-h-10 w-full items-center justify-between rounded px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 ${focusRing}`}>
                  {s.title}
                  <Icon name="chevron" className={`h-3 w-3 transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
              )}
              {open && s.items.map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  end={i.end ?? false}
                  className={({ isActive: a }) =>
                    `group flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm ${focusRing} ${
                      a ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`
                  }
                >
                  {({ isActive: a }) => (
                    <>
                      <Icon name={i.icon} className={`h-4 w-4 ${a ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-500'}`} />
                      <span className="truncate">{i.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
              {(user?.displayName ?? user?.email ?? '?').slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-slate-800">{user?.displayName}</div>
            <div className="truncate text-xs text-slate-500">{user?.email}</div>
          </div>
        </div>
        <button type="button" onClick={logout}
          className={`mt-2 flex min-h-11 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 ${focusRing}`}>
          <Icon name="logout" className="h-4 w-4 text-slate-400" />
          Sign out
        </button>
      </div>
    </>
  );

  const current = navSections.flatMap((s) => s.items).find(isActive);

  return (
    <div className="flex min-h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="no-print fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 h-full w-full bg-slate-900/40" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-80 max-w-[88vw] flex-col bg-white shadow-xl">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-3 backdrop-blur md:hidden">
          <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 ${focusRing}`}>
            <Icon name="menu" className="h-5 w-5" />
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{current?.label ?? 'DigitalOffice'}</span>
          <Link to="/app" aria-label="Dashboard" className={`rounded-md ${focusRing}`}>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-xs font-bold text-white">DO</span>
          </Link>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 p-3 outline-none sm:p-4 md:p-8">
          <VerifyEmailBanner />
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
