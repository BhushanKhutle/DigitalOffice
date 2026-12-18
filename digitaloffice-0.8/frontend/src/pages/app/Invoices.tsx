// DIGITALOFFICE_STAGE4_LIST_RENDERING_V1
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pager, usePaged } from '../../components/Pager';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, SkeletonRows, StatusBadge, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { displayDate, inr } from '../../lib/format';
import type { InvoiceSummary } from '../../lib/types';

/** Kept for other pages (InvoiceView, PurchaseView). */
export function paymentTone(s: string): 'green' | 'amber' | 'red' | 'slate' {
  return s === 'PAID' ? 'green' : s === 'PARTIAL' ? 'amber' : s === 'UNPAID' ? 'red' : 'slate';
}

export default function Invoices() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [list, setList] = useState<InvoiceSummary[] | null>(null); // null = still loading
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!business) return;
    fetchAllPages<InvoiceSummary>(biz('/invoices/page')).then(setList).catch((e) => { setList([]); setError(errorMessage(e)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return list ?? [];
    return (list ?? []).filter((i) => `${i.invoiceNumber} ${i.customerName}`.toLowerCase().includes(query));
  }, [list, q]);
  const paged = usePaged(filtered);
  const newButton = <Link to="/app/invoices/new"><Button>New invoice</Button></Link>;

  return (
    <>
      <PageHeader title="GST Invoices" subtitle="Invoice history, credit notes and payment status." actions={newButton} />
      {error && <Alert>{error}</Alert>}
      <Card title={list ? `${filtered.length} documents` : 'Documents'} actions={
        <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" placeholder="Search number / customer" aria-label="Search invoices"
          value={q} onChange={(e) => setQ(e.target.value)} />
      }>
        {list && list.length === 0 && !error ? (
          <EmptyState icon="invoice" title="No invoices yet" text="Create your first GST invoice. Tax is calculated automatically from the place of supply." action={newButton} />
        ) : (
          <div className="-m-5 touch-pan-x overscroll-x-contain overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 bg-white">
                <tr><Th>Number</Th><Th>Date</Th><Th>Customer</Th><Th right>Total</Th><Th right>Paid</Th><Th right>Outstanding</Th><Th>Status</Th></tr>
              </thead>
              <tbody>
                {list === null && <SkeletonRows cols={7} />}
                {paged.slice.map((i) => (
                  <tr key={i.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/invoices/${i.id}`)}>
                    <Td className="whitespace-nowrap font-medium text-indigo-700">
                      <Link to={`/app/invoices/${i.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{i.invoiceNumber}</Link>
                      {i.invoiceType === 'CREDIT_NOTE' && <span className="ml-2"><Badge tone="indigo">Credit note</Badge></span>}
                    </Td>
                    <Td className="whitespace-nowrap">{displayDate(i.invoiceDate)}</Td>
                    <Td>{i.customerName}</Td>
                    <Td right>{inr(i.grandTotal)}</Td>
                    <Td right>{i.invoiceType === 'TAX_INVOICE' ? inr(i.amountPaid) : '-'}</Td>
                    <Td right>{i.invoiceType === 'TAX_INVOICE' && i.status !== 'CANCELLED' ? inr(i.outstanding ?? 0) : '-'}</Td>
                    <Td>
                      {i.status === 'CANCELLED' ? <StatusBadge status="CANCELLED" /> : i.invoiceType === 'TAX_INVOICE' ? (
                        <span className="flex flex-wrap gap-1">
                          <StatusBadge status={i.paymentStatus} />
                          {i.creditStatus === 'PARTIAL' && <Badge tone="amber">Partly credited</Badge>}
                          {i.creditStatus === 'FULL' && <Badge>Fully credited</Badge>}
                        </span>
                      ) : null}
                    </Td>
                  </tr>
                ))}
                {list !== null && list.length > 0 && filtered.length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-slate-400">No invoices match "{q}".</td></tr>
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
