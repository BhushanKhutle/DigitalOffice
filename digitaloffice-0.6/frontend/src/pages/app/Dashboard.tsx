import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useBizPath, useBusiness } from '../../lib/business';
import { recentFiles, openLink } from '../../lib/fileStore';
import { firstOfMonth, inr, isoDate } from '../../lib/format';
import type { FinanceSummary, InvoiceSummary, ProductView } from '../../lib/types';

export default function Dashboard() {
  const { user } = useAuth();
  const { business, canViewFinancials } = useBusiness();
  const biz = useBizPath();
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [products, setProducts] = useState<ProductView[]>([]);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const recent = recentFiles();

  useEffect(() => {
    if (!business) return;
    api<InvoiceSummary[]>(biz('/invoices')).then(setInvoices).catch(() => undefined);
    api<ProductView[]>(biz('/products')).then(setProducts).catch(() => undefined);
    if (canViewFinancials) {
      api<FinanceSummary>(biz(`/finance/summary?from=${firstOfMonth()}&to=${isoDate()}`)).then(setSummary).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, canViewFinancials]);

  const monthStart = firstOfMonth();
  const monthInvoices = invoices.filter((i) => i.invoiceType === 'TAX_INVOICE' && i.status !== 'CANCELLED' && i.invoiceDate >= monthStart);
  const billed = monthInvoices.reduce((a, i) => a + Number(i.grandTotal), 0);
  const outstanding = invoices
    .filter((i) => i.invoiceType === 'TAX_INVOICE' && i.status !== 'CANCELLED')
    // server-calculated: total - paid - credited
    .reduce((a, i) => a + Number(i.outstanding ?? Number(i.grandTotal) - Number(i.amountPaid)), 0);
  const lowStock = products.filter((p) => p.lowStock);

  const stats = [
    { label: 'Invoiced this month', value: inr(billed), sub: `${monthInvoices.length} invoices` },
    { label: 'Outstanding receivables', value: inr(outstanding) },
    ...(canViewFinancials
      ? [{ label: 'Sales this month', value: inr(summary?.totalSales), sub: `Expenses ${inr(summary?.totalExpenses)}` }]
      : []),
    { label: 'Low-stock items', value: String(lowStock.length) },
  ];

  return (
    <>
      <PageHeader title={`Welcome${user?.displayName ? ', ' + user.displayName.split(' ')[0] : ''}`} subtitle={business?.name} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-xs font-medium text-slate-500">{s.label}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{s.value}</div>
            {s.sub && <div className="mt-1 text-xs text-slate-400">{s.sub}</div>}
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Quick actions">
          <div className="grid grid-cols-2 gap-3">
            {[
              ['/app/invoices/new', 'New GST invoice'],
              ['/app/quotations/new', 'New quotation'],
              ['/app/purchases/new', 'Record purchase'],
              ['/app/finance', 'Record a sale / expense'],
              ['/app/attendance', "Mark today's attendance"],
              ['/app/reports', 'GST & business reports'],
              ['/sheet', 'Open Sheet'],
              ['/writer', 'Open Writer'],
            ].filter(([to]) => canViewFinancials || (to !== '/app/purchases/new' && to !== '/app/reports')).map(([to, label]) => (
              <Link key={to} to={to} className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium hover:border-indigo-300 hover:bg-indigo-50">
                {label}
              </Link>
            ))}
          </div>
        </Card>
        <Card title="Recent files" actions={<Link to="/app/files" className="text-xs text-indigo-600">My Files</Link>}>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">Files you save or open from Sheet, Writer and PDF appear here.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {recent.slice(0, 6).map((r) => (
                <li key={`${r.place}:${r.id}`} className="flex items-center justify-between py-2">
                  <Link to={openLink(r)} className="truncate text-indigo-700 hover:underline">{r.title}</Link>
                  <span className="ml-2 shrink-0 text-xs text-slate-400">
                    {r.type === 'SHEET' ? 'Sheet' : r.type === 'WRITER' ? 'Writer' : 'PDF'} · {r.place === 'cloud' ? 'Cloud' : 'Browser'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Low-stock alerts" actions={<Link to="/app/products" className="text-xs text-indigo-600">View all</Link>}>
          {lowStock.length === 0 ? (
            <p className="text-sm text-slate-500">No items at or below their low-stock level.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {lowStock.slice(0, 8).map((p) => (
                <li key={p.product.id} className="flex justify-between py-2">
                  <span>{p.product.name}</span>
                  <span className="font-medium text-rose-600">{p.stock} {p.product.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
