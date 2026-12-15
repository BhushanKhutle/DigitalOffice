import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pager, usePaged } from '../../components/Pager';
import { Alert, Button, Card, EmptyState, PageHeader, SkeletonRows, StatusBadge, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr } from '../../lib/format';
import type { PurchaseSummary } from '../../lib/types';

export default function Purchases() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [list, setList] = useState<PurchaseSummary[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [onlyDue, setOnlyDue] = useState(false);

  useEffect(() => {
    if (!business) return;
    fetchAllPages<PurchaseSummary>(biz('/purchases/page')).then(setList).catch((e) => { setList([]); setError(errorMessage(e)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const filtered = (list ?? []).filter((p) =>
    `${p.supplierName} ${p.supplierInvoiceNumber ?? ''}`.toLowerCase().includes(q.toLowerCase()) &&
    (!onlyDue || (p.status === 'RECORDED' && p.paymentStatus !== 'PAID')));
  const paged = usePaged(filtered);
  const due = (list ?? []).filter((p) => p.status === 'RECORDED').reduce((a, p) => a + Number(p.grandTotal) - Number(p.amountPaid), 0);
  const newButton = <Link to="/app/purchases/new"><Button>Record purchase</Button></Link>;

  return (
    <>
      <PageHeader
        title="Purchases"
        subtitle={`Purchase bills with input GST. Recording a bill adds stock. Outstanding payables: ${inr(due)}`}
        actions={
          <>
            <Button variant="secondary" disabled={!filtered.length} onClick={() => exportSheets('purchases', [{
              name: 'Purchases',
              rows: filtered.map((p) => ({ Date: p.purchaseDate, Supplier: p.supplierName, 'Bill no': p.supplierInvoiceNumber ?? '',
                Taxable: Number(p.taxableTotal), GST: Number(p.taxTotal), Total: Number(p.grandTotal), Paid: Number(p.amountPaid),
                'Payment status': p.paymentStatus, Status: p.status })),
            }])}>Export Excel</Button>
            {newButton}
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      <Card title={list ? `${filtered.length} purchases` : 'Purchases'} actions={
        <>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} /> Unpaid only</label>
          <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" placeholder="Search supplier / bill no." aria-label="Search purchases"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </>
      }>
        {list && list.length === 0 && !error ? (
          <EmptyState icon="cart" title="No purchases recorded" text="Record a supplier bill to add stock and track input GST and payables." action={newButton} />
        ) : (
          <div className="-m-5 touch-pan-x overscroll-x-contain overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 bg-white"><tr><Th>Date</Th><Th>Supplier</Th><Th>Bill no.</Th><Th right>Taxable</Th><Th right>GST</Th><Th right>Total</Th><Th>Payment</Th></tr></thead>
              <tbody>
                {list === null && <SkeletonRows cols={7} />}
                {paged.slice.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/purchases/${p.id}`)}>
                    <Td className="whitespace-nowrap">{displayDate(p.purchaseDate)}</Td>
                    <Td className="font-medium">
                      <Link to={`/app/purchases/${p.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{p.supplierName}</Link>
                    </Td>
                    <Td>{p.supplierInvoiceNumber}</Td>
                    <Td right>{inr(p.taxableTotal)}</Td>
                    <Td right>{inr(p.taxTotal)}</Td>
                    <Td right>{inr(p.grandTotal)}</Td>
                    <Td>{p.status === 'CANCELLED' ? <StatusBadge status="CANCELLED" /> : <StatusBadge status={p.paymentStatus} />}</Td>
                  </tr>
                ))}
                {list !== null && list.length > 0 && filtered.length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-slate-400">No purchases match these filters.</td></tr>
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
