import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useBusiness } from '../lib/business';
import { ErrorBoundary } from './ErrorBoundary';
import { Logo, Spinner } from './ui';

const sections = [
  {
    title: 'Workspace',
    items: [{ to: '/app', label: 'Dashboard', end: true }],
  },
  {
    title: 'Office',
    items: [
      { to: '/app/files', label: 'My Files' },
      { to: '/sheet', label: 'Sheet' },
      { to: '/writer', label: 'Writer' },
      { to: '/pdf', label: 'PDF' },
    ],
  },
  {
    title: 'Sales',
    items: [
      { to: '/app/invoices', label: 'GST Invoices' },
      { to: '/app/quotations', label: 'Quotations' },
      { to: '/app/reminders', label: 'Payment Reminders' },
      { to: '/app/customers', label: 'Customers' },
    ],
  },
  {
    title: 'Purchases & Stock',
    items: [
      { to: '/app/purchases', label: 'Purchases' },
      { to: '/app/suppliers', label: 'Suppliers' },
      { to: '/app/products', label: 'Products & Stock' },
    ],
  },
  {
    title: 'Accounts',
    items: [
      { to: '/app/finance', label: 'Sales & Expenses' },
      { to: '/app/reports', label: 'Reports' },
    ],
  },
  {
    title: 'People',
    items: [
      { to: '/app/employees', label: 'Employees', manager: true },
      { to: '/app/attendance', label: 'Attendance' },
      { to: '/app/salary', label: 'Salary', manager: true },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/app/business', label: 'Business Profile' },
      { to: '/app/team', label: 'Team' },
      { to: '/app/subscription', label: 'Subscription' },
    ],
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { business, businesses, setActive, loading, isManager, role } = useBusiness();
  const visible = (i: { manager?: boolean }) => !i.manager || isManager;
  const navSections = sections.map((s) => ({ ...s, items: (s.items as { to: string; label: string; end?: boolean; manager?: boolean }[]).filter(visible) }));
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) return <Spinner />;
  const needsProfile = businesses.length === 0 && location.pathname !== '/app/business';
  if (needsProfile) return <Navigate to="/app/business" replace />;

  return (
    <div className="flex min-h-full">
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="px-4 py-4">
          <Link to="/">
            <Logo />
          </Link>
        </div>
        {businesses.length > 1 && (
          <div className="px-4 pb-2">
            <select
              className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
              value={business?.id}
              onChange={(e) => setActive(Number(e.target.value))}
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        )}
        {business && businesses.length === 1 && (
          <div className="mx-4 mb-2 truncate rounded-md bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">{business.name}</div>
        )}
        {role && <div className="mx-4 mb-1 text-[11px] text-slate-400">Your role: {role}</div>}
        <nav className="flex-1 overflow-y-auto px-2 pb-4">
          {navSections.map((s) => (
            <div key={s.title} className="mt-3">
              <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.title}</div>
              {s.items.map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  end={i.end ?? false}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`
                  }
                >
                  {i.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-2">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
            ) : (
              <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-200 text-xs font-semibold">
                {(user?.displayName ?? user?.email ?? '?').slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{user?.displayName}</div>
              <div className="truncate text-xs text-slate-500">{user?.email}</div>
            </div>
          </div>
          <button onClick={logout} className="mt-2 w-full rounded-md px-3 py-1.5 text-left text-sm text-slate-600 hover:bg-slate-100">
            Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
          <Link to="/app"><Logo /></Link>
          <select
            className="rounded-md border border-slate-300 px-2 py-1 text-sm"
            value={location.pathname}
            onChange={(e) => navigate(e.target.value)}
          >
            {navSections.flatMap((s) => s.items).map((i) => (
              <option key={i.to} value={i.to}>{i.label}</option>
            ))}
          </select>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
