import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pager, usePaged } from '../../components/Pager';
import { Alert, Badge, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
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
    api<QuotationSummary[]>(biz('/quotations')).then(setList).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const filtered = (list ?? []).filter((x) =>
    `${x.quotationNumber} ${x.customerName}`.toLowerCase().includes(q.toLowerCase()) &&
    (filter === 'ALL' || effectiveStatus(x) === filter));
  const paged = usePaged(filtered);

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
            <Link to="/app/quotations/new"><Button>New quotation</Button></Link>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      <Card
        title={`${filtered.length} quotations`}
        actions={
          <>
            <select className="rounded-md border border-slate-300 px-2 py-1 text-sm" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Status filter">
              {FILTERS.map((f) => <option key={f} value={f}>{f === 'ALL' ? 'All statuses' : f}</option>)}
            </select>
            <input className="rounded-md border border-slate-300 px-2 py-1 text-sm" placeholder="Search number / customer" value={q} onChange={(e) => setQ(e.target.value)} />
          </>
        }
      >
        {list === null ? <Spinner /> : (
          <div className="-m-5 overflow-x-auto">
            <table className="w-full">
              <thead><tr><Th>Number</Th><Th>Date</Th><Th>Valid until</Th><Th>Customer</Th><Th right>Total</Th><Th>Status</Th></tr></thead>
              <tbody>
                {paged.slice.map((x) => {
                  const st = effectiveStatus(x);
                  return (
                    <tr key={x.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/quotations/${x.id}`)}>
                      <Td className="font-medium text-indigo-700">{x.quotationNumber}</Td>
                      <Td>{displayDate(x.quotationDate)}</Td>
                      <Td>{displayDate(x.validUntil)}</Td>
                      <Td>{x.customerName}</Td>
                      <Td right>{inr(x.grandTotal)}</Td>
                      <Td><Badge tone={quotationTone(st)}>{st}</Badge></Td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && <tr><Td className="text-slate-400">No quotations found.</Td></tr>}
              </tbody>
            </table>
            <Pager {...paged} />
          </div>
        )}
      </Card>
    </>
  );
}
