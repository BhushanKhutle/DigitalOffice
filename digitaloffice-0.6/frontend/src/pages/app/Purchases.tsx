import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pager, usePaged } from '../../components/Pager';
import { Alert, Badge, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr } from '../../lib/format';
import type { PurchaseSummary } from '../../lib/types';
import { paymentTone } from './Invoices';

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
    api<PurchaseSummary[]>(biz('/purchases')).then(setList).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const filtered = (list ?? []).filter((p) =>
    `${p.supplierName} ${p.supplierInvoiceNumber ?? ''}`.toLowerCase().includes(q.toLowerCase()) &&
    (!onlyDue || (p.status === 'RECORDED' && p.paymentStatus !== 'PAID')));
  const paged = usePaged(filtered);
  const due = (list ?? []).filter((p) => p.status === 'RECORDED').reduce((a, p) => a + Number(p.grandTotal) - Number(p.amountPaid), 0);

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
            <Link to="/app/purchases/new"><Button>Record purchase</Button></Link>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      <Card title={`${filtered.length} purchases`} actions={
        <>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} /> Unpaid only</label>
          <input className="rounded-md border border-slate-300 px-2 py-1 text-sm" placeholder="Search supplier / bill no." value={q} onChange={(e) => setQ(e.target.value)} />
        </>
      }>
        {list === null ? <Spinner /> : (
          <div className="-m-5 overflow-x-auto">
            <table className="w-full">
              <thead><tr><Th>Date</Th><Th>Supplier</Th><Th>Bill no.</Th><Th right>Taxable</Th><Th right>GST</Th><Th right>Total</Th><Th>Payment</Th></tr></thead>
              <tbody>
                {paged.slice.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/purchases/${p.id}`)}>
                    <Td>{displayDate(p.purchaseDate)}</Td>
                    <Td className="font-medium">{p.supplierName}</Td>
                    <Td>{p.supplierInvoiceNumber}</Td>
                    <Td right>{inr(p.taxableTotal)}</Td>
                    <Td right>{inr(p.taxTotal)}</Td>
                    <Td right>{inr(p.grandTotal)}</Td>
                    <Td>{p.status === 'CANCELLED' ? <Badge>Cancelled</Badge> : <Badge tone={paymentTone(p.paymentStatus)}>{p.paymentStatus}</Badge>}</Td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><Td className="text-slate-400">No purchases recorded.</Td></tr>}
              </tbody>
            </table>
            <Pager {...paged} />
          </div>
        )}
      </Card>
    </>
  );
}
