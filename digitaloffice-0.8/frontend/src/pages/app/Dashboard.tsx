import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../../components/icons';
import { Card, EmptyState, focusRing, PageHeader, Skeleton, StatCard } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useBizPath, useBusiness } from '../../lib/business';
import { recentFiles, openLink } from '../../lib/fileStore';
import { firstOfMonth, inr, isoDate } from '../../lib/format';
import type { FinanceSummary, InvoiceSummary, ProductView } from '../../lib/types';

const QUICK: { to: string; label: string; icon: IconName; financial?: boolean }[] = [
  { to: '/app/invoices/new', label: 'New GST invoice', icon: 'invoice' },
  { to: '/app/quotations/new', label: 'New quotation', icon: 'quote' },
  { to: '/app/purchases/new', label: 'Record purchase', icon: 'cart', financial: true },
  { to: '/app/finance', label: 'Record a sale / expense', icon: 'wallet' },
  { to: '/app/attendance', label: "Mark today's attendance", icon: 'calendar' },
  { to: '/app/reports', label: 'GST & business reports', icon: 'chart', financial: true },
  { to: '/sheet', label: 'Open Sheet', icon: 'sheet' },
  { to: '/writer', label: 'Open Writer', icon: 'doc' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const { business, canViewFinancials } = useBusiness();
  const biz = useBizPath();
  const [invoices, setInvoices] = useState<InvoiceSummary[] | null>(null);
  const [products, setProducts] = useState<ProductView[] | null>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const recent = recentFiles();

  useEffect(() => {
    if (!business) return;
    api<InvoiceSummary[]>(biz('/invoices')).then(setInvoices).catch(() => setInvoices([]));
    api<ProductView[]>(biz('/products')).then(setProducts).catch(() => setProducts([]));
    if (canViewFinancials) {
      api<FinanceSummary>(biz(`/finance/summary?from=${firstOfMonth()}&to=${isoDate()}`)).then(setSummary).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, canViewFinancials]);

  const monthStart = firstOfMonth();
  const inv = invoices ?? [];
  const monthInvoices = inv.filter((i) => i.invoiceType === 'TAX_INVOICE' && i.status !== 'CANCELLED' && i.invoiceDate >= monthStart);
  const billed = monthInvoices.reduce((a, i) => a + Number(i.grandTotal), 0);
  const open = inv.filter((i) => i.invoiceType === 'TAX_INVOICE' && i.status !== 'CANCELLED');
  // server-calculated: total - paid - credited
  const outstanding = open.reduce((a, i) => a + Number(i.outstanding ?? Number(i.grandTotal) - Number(i.amountPaid)), 0);
  const unpaidCount = open.filter((i) => Number(i.outstanding ?? 0) > 0).length;
  const lowStock = (products ?? []).filter((p) => p.lowStock);
  const firstName = user?.displayName ? user.displayName.split(' ')[0] : '';

  return (
    <>
      <PageHeader title={`Welcome${firstName ? `, ${firstName}` : ''}`} subtitle={business?.name} />
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Invoiced this month" icon="invoice" to="/app/invoices" loading={invoices === null}
          value={inr(billed)} sub={`${monthInvoices.length} invoice${monthInvoices.length === 1 ? '' : 's'}`} />
        <StatCard label="Outstanding receivables" icon="bell" to="/app/reminders" tone={outstanding > 0 ? 'amber' : 'green'}
          loading={invoices === null} value={inr(outstanding)} sub={unpaidCount ? `${unpaidCount} unpaid - send reminders` : 'All collected'} />
        {canViewFinancials && (
          <StatCard label="Sales this month" icon="wallet" to="/app/finance" tone="green" loading={summary === null}
            value={inr(summary?.totalSales)} sub={`Expenses ${inr(summary?.totalExpenses)}`} />
        )}
        <StatCard label="Low-stock items" icon="box" to="/app/products" tone={lowStock.length ? 'red' : 'green'}
          loading={products === null} value={String(lowStock.length)} sub={lowStock.length ? 'Need restocking' : 'Stock levels OK'} />
      </div>

      <div className="mt-5 grid min-w-0 gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-3">
        <Card title="Quick actions">
          <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
            {QUICK.filter((a) => canViewFinancials || !a.financial).map((a) => (
              <Link key={a.to} to={a.to}
                className={`flex min-h-12 min-w-0 items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 ${focusRing}`}>
                <Icon name={a.icon} className="h-4 w-4 text-indigo-500" />
                <span className="min-w-0 leading-tight">{a.label}</span>
              </Link>
            ))}
          </div>
        </Card>
        <Card title="Recent files" actions={<Link to="/app/files" className="text-xs font-medium text-indigo-600 hover:underline">My Files</Link>}>
          {recent.length === 0 ? (
            <EmptyState icon="folder" title="No recent files" text="Files you save or open in Sheet, Writer and PDF appear here." />
          ) : (
            <ul className="-my-2 divide-y divide-slate-100 text-sm">
              {recent.slice(0, 6).map((r) => (
                <li key={`${r.place}:${r.id}`} className="flex items-center gap-2 py-2">
                  <Icon name={r.type === 'SHEET' ? 'sheet' : r.type === 'WRITER' ? 'doc' : 'pdf'} className="h-4 w-4 text-slate-400" />
                  <Link to={openLink(r)} className="min-w-0 flex-1 truncate text-indigo-700 hover:underline">{r.title}</Link>
                  <span className="shrink-0 text-xs text-slate-400">{r.place === 'cloud' ? 'Cloud' : 'Browser'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Low-stock alerts" actions={<Link to="/app/products" className="text-xs font-medium text-indigo-600 hover:underline">View all</Link>}>
          {products === null ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
          ) : lowStock.length === 0 ? (
            <EmptyState icon="check" title="Stock levels OK" text="No items at or below their low-stock level." />
          ) : (
            <ul className="-my-2 divide-y divide-slate-100 text-sm">
              {lowStock.slice(0, 8).map((p) => (
                <li key={p.product.id} className="flex justify-between gap-2 py-2">
                  <span className="min-w-0 truncate">{p.product.name}</span>
                  <span className="shrink-0 font-medium tabular-nums text-rose-600">{p.stock} {p.product.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
