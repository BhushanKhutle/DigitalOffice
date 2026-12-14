import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Logo } from './ui';

const nav = [
  { to: '/sheet', label: 'Sheet' },
  { to: '/writer', label: 'Writer' },
  { to: '/pdf', label: 'PDF' },
  { to: '/files', label: 'My Files' },
  { to: '/pricing', label: 'Pricing' },
];

export function PublicLayout() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/">
            <Logo />
          </Link>
          <nav className="hidden gap-6 text-sm font-medium text-slate-600 md:flex">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'text-indigo-600' : 'hover:text-slate-900')}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          {user ? (
            <Link to="/app" className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              Open workspace
            </Link>
          ) : (
            <Link to="/login" className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50">
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500">
          <span>&copy; {new Date().getFullYear()} DigitalOffice.work - Your Complete Digital Office</span>
          <span>Documents you edit without signing in never leave your browser.</span>
        </div>
      </footer>
    </div>
  );
}
