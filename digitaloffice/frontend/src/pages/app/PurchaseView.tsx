import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { discountLabel } from '../../components/LineItemsEditor';
import { Alert, Badge, Button, Card, Field, inputCls, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { displayDate, inr, isoDate, num } from '../../lib/format';
import { stateName } from '../../lib/states';
import { PAYMENT_MODES, type Purchase, type SupplierView } from '../../lib/types';
import { paymentTone } from './Invoices';

export default function PurchaseView() {
  const { id } = useParams();
  const { business, isManager } = useBusiness();
  const biz = useBizPath();
  const [p, setP] = useState<Purchase | null>(null);
  const [supplier, setSupplier] = useState<SupplierView | null>(null);
  const [error, setError] = useState('');
  const [pay, setPay] = useState({ amount: '', mode: 'BANK', paidOn: isoDate(), reference: '' });

  useEffect(() => {
    if (!business || !id) return;
    api<Purchase>(biz(`/purchases/${id}`)).then((pu) => {
      setP(pu);
      api<SupplierView[]>(biz('/suppliers')).then((l) => setSupplier(l.find((s) => s.supplier.id === pu.supplierId) ?? null)).catch(() => undefined);
    }).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, business?.id]);

  const recordPayment = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setP(await api<Purchase>(biz(`/purchases/${id}/payments`), { method: 'POST', body: { ...pay, amount: Number(pay.amount) } }));
      setPay((x) => ({ ...x, amount: '', reference: '' }));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const cancel = async () => {
    if (!confirm('Cancel this purchase? Stock added by it will be reversed.')) return;
    try {
      setP(await api<Purchase>(biz(`/purchases/${id}/cancel`), { method: 'POST' }));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (!p) return error ? <Alert>{error}</Alert> : <Spinner />;
  const outstanding = Number(p.grandTotal) - Number(p.amountPaid);
  const active = p.status === 'RECORDED';
  const intra = Number(p.igstTotal) === 0;

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/app/purchases" className="text-sm text-indigo-600 hover:underline">&larr; All purchases</Link>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => window.print()}>Print</Button>
          {active && isManager && Number(p.amountPaid) === 0 && <Button variant="danger" onClick={cancel}>Cancel purchase</Button>}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <article className="print-area rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap justify-between gap-4 border-b border-slate-200 pb-4 text-sm">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-500">Supplier</div>
              <div className="font-semibold">{supplier?.supplier.name ?? `#${p.supplierId}`}</div>
              {supplier?.supplier.gstin && <div>GSTIN: {supplier.supplier.gstin}</div>}
              {supplier?.supplier.stateCode && <div className="text-slate-500">{stateName(supplier.supplier.stateCode)}</div>}
            </div>
            <div className="text-right">
              <div className="text-base font-bold uppercase text-indigo-700">Purchase</div>
              <div>Bill no: {p.supplierInvoiceNumber || '-'}</div>
              <div>Date: {displayDate(p.purchaseDate)}</div>
              {!active && <div className="font-bold text-rose-600">CANCELLED</div>}
            </div>
          </div>
          <div className="-mx-6 mt-4 overflow-x-auto">
            <table className="w-full">
              <thead><tr><Th>Description</Th><Th>HSN</Th><Th right>Qty</Th><Th right>Rate</Th><Th right>Disc.</Th><Th right>Taxable</Th><Th right>GST</Th><Th right>Total</Th></tr></thead>
              <tbody>
                {p.items.map((i) => (
                  <tr key={i.id}>
                    <Td>{i.description}</Td>
                    <Td>{i.hsnSac}</Td>
                    <Td right>{num(i.quantity, 3)} {i.unit}</Td>
                    <Td right>{num(i.unitPrice)}</Td>
                    <Td right>{discountLabel(i)}</Td>
                    <Td right>{num(i.taxableValue)}</Td>
                    <Td right>{num(i.taxAmount)} <span className="text-xs text-slate-400">({Number(i.taxRate)}%)</span></Td>
                    <Td right>{num(i.lineTotal)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="ml-auto mt-4 w-64 space-y-1 text-sm">
            <div className="flex justify-between"><dt>Taxable</dt><dd>{inr(p.taxableTotal)}</dd></div>
            {intra ? (
              <>
                <div className="flex justify-between"><dt>CGST (input)</dt><dd>{inr(p.cgstTotal)}</dd></div>
                <div className="flex justify-between"><dt>SGST (input)</dt><dd>{inr(p.sgstTotal)}</dd></div>
              </>
            ) : <div className="flex justify-between"><dt>IGST (input)</dt><dd>{inr(p.igstTotal)}</dd></div>}
            <div className="flex justify-between border-t border-slate-200 pt-1 font-bold"><dt>Total</dt><dd>{inr(p.grandTotal)}</dd></div>
          </dl>
          {p.notes && <p className="mt-4 whitespace-pre-line text-sm text-slate-600">{p.notes}</p>}
        </article>

        <div className="no-print space-y-6">
          <Card title="Payment">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Status</span>{active ? <Badge tone={paymentTone(p.paymentStatus)}>{p.paymentStatus}</Badge> : <Badge>CANCELLED</Badge>}</div>
              <div className="flex justify-between"><span>Paid</span><span>{inr(p.amountPaid)}</span></div>
              <div className="flex justify-between font-medium"><span>Outstanding</span><span>{inr(outstanding)}</span></div>
            </div>
          </Card>
          {active && outstanding > 0 && (
            <Card title="Pay supplier">
              <form onSubmit={recordPayment} className="space-y-3">
                <Field label="Amount"><input className={inputCls} type="number" step="0.01" min="0.01" max={outstanding} value={pay.amount} onChange={(e) => setPay((x) => ({ ...x, amount: e.target.value }))} required /></Field>
                <Field label="Mode">
                  <select className={inputCls} value={pay.mode} onChange={(e) => setPay((x) => ({ ...x, mode: e.target.value }))}>
                    {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Field>
                <Field label="Date"><input className={inputCls} type="date" value={pay.paidOn} onChange={(e) => setPay((x) => ({ ...x, paidOn: e.target.value }))} /></Field>
                <Field label="Reference"><input className={inputCls} value={pay.reference} onChange={(e) => setPay((x) => ({ ...x, reference: e.target.value }))} placeholder="UTR / cheque no." /></Field>
                <Button type="submit" className="w-full">Save payment</Button>
                <button type="button" className="w-full text-xs text-indigo-600 hover:underline" onClick={() => setPay((x) => ({ ...x, amount: outstanding.toFixed(2) }))}>Fill full outstanding</button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
