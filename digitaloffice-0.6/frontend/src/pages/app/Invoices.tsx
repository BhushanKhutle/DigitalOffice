import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Badge, Button, Card, PageHeader, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { displayDate, inr } from '../../lib/format';
import type { InvoiceSummary } from '../../lib/types';

export function paymentTone(s: string): 'green' | 'amber' | 'red' | 'slate' {
  return s === 'PAID' ? 'green' : s === 'PARTIAL' ? 'amber' : s === 'UNPAID' ? 'red' : 'slate';
}

export default function Invoices() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [list, setList] = useState<InvoiceSummary[]>([]);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!business) return;
    api<InvoiceSummary[]>(biz('/invoices')).then(setList).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const filtered = list.filter((i) => `${i.invoiceNumber} ${i.customerName}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader
        title="GST Invoices"
        subtitle="Invoice history, credit notes and payment status."
        actions={<Link to="/app/invoices/new"><Button>New invoice</Button></Link>}
      />
      {error && <Alert>{error}</Alert>}
      <Card title={`${list.length} documents`} actions={
        <input className="rounded-md border border-slate-300 px-2 py-1 text-sm" placeholder="Search number / customer" value={q} onChange={(e) => setQ(e.target.value)} />
      }>
        <div className="-m-5 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr><Th>Number</Th><Th>Date</Th><Th>Customer</Th><Th right>Total</Th><Th right>Paid</Th><Th right>Outstanding</Th><Th>Status</Th></tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/invoices/${i.id}`)}>
                  <Td className="font-medium text-indigo-700">
                    {i.invoiceNumber}
                    {i.invoiceType === 'CREDIT_NOTE' && <span className="ml-2"><Badge tone="indigo">Credit note</Badge></span>}
                  </Td>
                  <Td>{displayDate(i.invoiceDate)}</Td>
                  <Td>{i.customerName}</Td>
                  <Td right>{inr(i.grandTotal)}</Td>
                  <Td right>{i.invoiceType === 'TAX_INVOICE' ? inr(i.amountPaid) : '-'}</Td>
                  <Td right>{i.invoiceType === 'TAX_INVOICE' && i.status !== 'CANCELLED' ? inr(i.outstanding ?? 0) : '-'}</Td>
                  <Td>
                    {i.status === 'CANCELLED' ? <Badge>Cancelled</Badge> : i.invoiceType === 'TAX_INVOICE' ? (
                      <span className="flex flex-wrap gap-1">
                        <Badge tone={paymentTone(i.paymentStatus)}>{i.paymentStatus}</Badge>
                        {i.creditStatus === 'PARTIAL' && <Badge tone="amber">Partly credited</Badge>}
                        {i.creditStatus === 'FULL' && <Badge>Fully credited</Badge>}
                      </span>
                    ) : null}
                  </Td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><Td className="text-slate-400">No invoices yet.</Td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
