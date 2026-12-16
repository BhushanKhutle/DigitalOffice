import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './icons';

/*
 * DigitalOffice design system (Tailwind). Existing components keep their names and props; U1 (UI/UX) added:
 * focus rings, Button `loading`, StatusBadge/statusLabel, EmptyState, Skeleton/SkeletonRows, StatCard.
 * Dialogs live in Dialog.tsx, toasts in Toast.tsx, icons in icons.tsx.
 */

/** Shared visible keyboard focus ring (mouse clicks don't show it). */
export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2';

export const inputCls =
  'min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 disabled:bg-indigo-300',
  secondary: 'border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50 disabled:text-slate-400',
  danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700 disabled:bg-rose-300',
  ghost: 'text-slate-600 hover:bg-slate-100',
};

export function Button({
  variant = 'primary',
  className = '',
  loading = false,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${focusRing} ${variants[variant]} ${className}`}
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function Card({ title, actions, children, className = '' }: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'info' | 'success'; children: ReactNode }) {
  const cls = {
    error: 'border-rose-200 bg-rose-50 text-rose-700',
    info: 'border-sky-200 bg-sky-50 text-sky-700',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  }[kind];
  const icon: IconName = kind === 'error' ? 'alert' : kind === 'success' ? 'check' : 'info';
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`mb-4 flex items-start gap-2 rounded-md border px-4 py-2 text-sm ${cls}`}>
      <Icon name={icon} className="mt-0.5 h-4 w-4" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

type Tone = 'slate' | 'green' | 'amber' | 'red' | 'indigo';

export function Badge({ children, tone = 'slate', dot = false }: { children: ReactNode; tone?: Tone; dot?: boolean }) {
  const cls = {
    slate: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-rose-100 text-rose-700',
    indigo: 'bg-indigo-100 text-indigo-700',
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Readable labels for status codes stored by the backend (the codes themselves never change). */
const STATUS: Record<string, { label: string; tone: Tone }> = {
  PAID: { label: 'Paid', tone: 'green' },
  PARTIAL: { label: 'Part paid', tone: 'amber' },
  UNPAID: { label: 'Unpaid', tone: 'red' },
  NA: { label: '-', tone: 'slate' },
  ISSUED: { label: 'Issued', tone: 'indigo' },
  CANCELLED: { label: 'Cancelled', tone: 'slate' },
  RECORDED: { label: 'Recorded', tone: 'indigo' },
  DRAFT: { label: 'Draft', tone: 'slate' },
  SENT: { label: 'Sent', tone: 'indigo' },
  ACCEPTED: { label: 'Accepted', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
  EXPIRED: { label: 'Expired', tone: 'amber' },
  CONVERTED: { label: 'Converted', tone: 'green' },
  PENDING: { label: 'Pending', tone: 'amber' },
};

export function statusLabel(code?: string | null): string {
  if (!code) return '';
  return STATUS[code]?.label ?? code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ');
}

export function StatusBadge({ status, tone }: { status?: string | null; tone?: Tone }) {
  if (!status) return null;
  return <Badge tone={tone ?? STATUS[status]?.tone ?? 'slate'} dot>{statusLabel(status)}</Badge>;
}

export function Spinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" aria-hidden="true" />
      {label}
    </div>
  );
}

/** Grey placeholder block while data loads. */
export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <span className={`block animate-pulse rounded bg-slate-200/80 ${className}`} aria-hidden="true" />;
}

/** Placeholder table rows for a <tbody> while a list loads (avoids flashing "No items yet"). */
export function SkeletonRows({ rows = 5, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="border-b border-slate-100 px-3 py-3">
              <Skeleton className={`h-3.5 ${c === 0 ? 'w-3/4' : 'w-1/2'}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Friendly "nothing here yet" panel with an optional primary action. */
export function EmptyState({ title, text, action, icon = 'inbox' }: { title: string; text?: ReactNode; action?: ReactNode; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-400">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-medium text-slate-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Dashboard metric card. With `to`, the whole card is a link. */
export function StatCard({ label, value, sub, icon, to, loading = false, tone = 'indigo' }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: IconName;
  to?: string;
  loading?: boolean;
  tone?: 'indigo' | 'green' | 'amber' | 'red';
}) {
  const iconTone = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-rose-50 text-rose-600',
  }[tone];
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className="mt-2 truncate text-2xl font-semibold tabular-nums text-slate-900">
          {loading ? <Skeleton className="h-7 w-28" /> : value}
        </div>
        {sub && !loading && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
      </div>
      {icon && (
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${iconTone}`}>
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
      )}
    </div>
  );
  const cls = 'block rounded-xl border border-slate-200 bg-white p-5 shadow-sm';
  return to ? (
    <Link to={to} className={`${cls} transition hover:border-indigo-200 hover:shadow ${focusRing}`}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold text-slate-900 ${className}`}>
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-xs font-bold text-white">DO</span>
      <span>
        DigitalOffice<span className="text-indigo-600">.work</span>
      </span>
    </span>
  );
}

export function Th({ children, right }: { children?: ReactNode; right?: boolean }) {
  return (
    <th scope="col" className={`border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 ${right ? 'text-right' : 'text-left'}`}>
      {children}
    </th>
  );
}

export function Td({ children, right, className = '', colSpan }: { children?: ReactNode; right?: boolean; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={`border-b border-slate-100 px-3 py-2 text-sm ${right ? 'text-right tabular-nums' : ''} ${className}`}>{children}</td>;
}
