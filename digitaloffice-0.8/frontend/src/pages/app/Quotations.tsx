import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pager, usePaged } from '../../components/Pager';
import { Alert, Button, Card, EmptyState, PageHeader, SkeletonRows, StatusBadge, statusLabel, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr, isoDate } from '../../lib/format';
import type { QuotationStatus, QuotationSummary } from '../../lib/types';

export function quotationTone(s: QuotationStatus | 'EXPIRED'): 'slate' | 'indigo' | 'green' | 'red' | 'amber' {
  return s === 'ACCEPTED' ? 'green' : s === 'REJECTED' || s === 'EXPIRED' ? 'red' : s === 'SENT' ? 'indigo' : s === 'CONVERTED' ? 'amber' : 'slate';
}

export function effectiveStatus(q: { status: QuotationStatus; validUntil?: string }): QuotationStatus | 'EXPIRED' {
  if ((q.status === 'DRAFT' || q.status === 'SENT') && q.validUntil && q.validUntil < isoDate()) return 'EXPIRED';
  return q.status;
}

const FILTERS = ['ALL', 'DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'CONVERTED', 'EXPIRED'] as const;

export default function Quotations() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [list, setList] = useState<QuotationSummary[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('ALL');

  useEffect(() => {
    if (!business) return;
    fetchAllPages<QuotationSummary>(biz('/quotations/page')).then(setList).catch((e) => { setList([]); setError(errorMessage(e)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const filtered = (list ?? []).filter((x) =>
    `${x.quotationNumber} ${x.customerName}`.toLowerCase().includes(q.toLowerCase()) &&
    (filter === 'ALL' || effectiveStatus(x) === filter));
  const paged = usePaged(filtered);
  const newButton = <Link to="/app/quotations/new"><Button>New quotation</Button></Link>;

  return (
    <>
      <PageHeader
        title="Quotations"
        subtitle="Estimates with GST. Accepted quotations convert into tax invoices in one click."
        actions={
          <>
            <Button variant="secondary" disabled={!filtered.length} onClick={() => exportSheets('quotations', [{
              name: 'Quotations',
              rows: filtered.map((x) => ({ Number: x.quotationNumber, Date: x.quotationDate, 'Valid until': x.validUntil ?? '',
                Customer: x.customerName, Total: Number(x.grandTotal), Status: effectiveStatus(x) })),
            }])}>Export Excel</Button>
            {newButton}
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      <Card
        title={list ? `${filtered.length} quotations` : 'Quotations'}
        actions={
          <>
            <select className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Status filter">
              {FILTERS.map((f) => <option key={f} value={f}>{f === 'ALL' ? 'All statuses' : statusLabel(f)}</option>)}
            </select>
            <input className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" placeholder="Search number / customer" aria-label="Search quotations"
              value={q} onChange={(e) => setQ(e.target.value)} />
          </>
        }
      >
        {list && list.length === 0 && !error ? (
          <EmptyState icon="quote" title="No quotations yet" text="Send a GST estimate; when the customer accepts, convert it into an invoice in one click." action={newButton} />
        ) : (
          <div className="-m-5 overflow-x-auto">
            <table className="w-full">
              <thead className="sticky top-0 bg-white"><tr><Th>Number</Th><Th>Date</Th><Th>Valid until</Th><Th>Customer</Th><Th right>Total</Th><Th>Status</Th></tr></thead>
              <tbody>
                {list === null && <SkeletonRows cols={6} />}
                {paged.slice.map((x) => {
                  const st = effectiveStatus(x);
                  return (
                    <tr key={x.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/quotations/${x.id}`)}>
                      <Td className="whitespace-nowrap font-medium text-indigo-700">
                        <Link to={`/app/quotations/${x.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{x.quotationNumber}</Link>
                      </Td>
                      <Td className="whitespace-nowrap">{displayDate(x.quotationDate)}</Td>
                      <Td className="whitespace-nowrap">{displayDate(x.validUntil)}</Td>
                      <Td>{x.customerName}</Td>
                      <Td right>{inr(x.grandTotal)}</Td>
                      <Td><StatusBadge status={st} tone={quotationTone(st)} /></Td>
                    </tr>
                  );
                })}
                {list !== null && list.length > 0 && filtered.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-slate-400">No quotations match these filters.</td></tr>
                )}
              </tbody>
            </table>
            <Pager {...paged} />
          </div>
        )}
      </Card>
    </>
  );
}
