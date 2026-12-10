import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { discountLabel } from '../../components/LineItemsEditor';
import { Alert, Badge, Button, Card, Field, inputCls } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { displayDate, inr, isoDate, num } from '../../lib/format';
import { stateName } from '../../lib/states';
import { PAYMENT_MODES, type Invoice } from '../../lib/types';
import { paymentTone } from './Invoices';

export default function InvoiceView() {
  const { id } = useParams();
  const { business, isManager } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [error, setError] = useState('');
  const [pay, setPay] = useState({ amount: '', mode: 'UPI', paidOn: isoDate(), reference: '' });

  useEffect(() => {
    if (!business || !id) return;
    api<Invoice>(biz(`/invoices/${id}`)).then(setInv).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, business?.id]);

  const act = async (fn: () => Promise<Invoice>, goTo = false) => {
    setError('');
    try {
      const r = await fn();
      if (goTo) navigate(`/app/invoices/${r.id}`);
      else setInv(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const recordPayment = (e: FormEvent) => {
    e.preventDefault();
    act(() => api<Invoice>(biz(`/invoices/${id}/payments`), { method: 'POST', body: { ...pay, amount: Number(pay.amount) } }))
      .then(() => setPay((p) => ({ ...p, amount: '', reference: '' })));
  };

  if (!inv) return error ? <Alert>{error}</Alert> : null;

  const isTax = inv.invoiceType === 'TAX_INVOICE';
  const active = inv.status !== 'CANCELLED';
  const outstanding = Number(inv.grandTotal) - Number(inv.amountPaid);
  const intra = inv.supplyType === 'INTRA';
  const hasDiscount = inv.items.some((i) => Number(i.discount ?? 0) > 0);

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/app/invoices" className="text-sm text-indigo-600 hover:underline">&larr; All invoices</Link>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>Print / Save PDF</Button>
          {isTax && <Button variant="secondary" onClick={() => navigate(`/app/invoices/new?from=${inv.id}`)}>Duplicate</Button>}
          {isTax && active && isManager && (
            <Button variant="secondary" onClick={() => confirm('Create a full credit note for this invoice?') &&
              act(() => api<Invoice>(biz(`/invoices/${inv.id}/credit-note`), { method: 'POST' }), true)}>
              Credit note
            </Button>
          )}
          {isTax && active && isManager && Number(inv.amountPaid) === 0 && (
            <Button variant="danger" onClick={() => confirm('Cancel this invoice? Stock will be restored.') &&
              act(() => api<Invoice>(biz(`/invoices/${inv.id}/cancel`), { method: 'POST' }))}>
              Cancel invoice
            </Button>
          )}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-3">
        <article className="print-area rounded-xl border border-slate-200 bg-white p-8 text-sm shadow-sm lg:col-span-2">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-lg font-bold">{business?.legalName || business?.name}</h1>
              <div className="text-slate-600">
                {[business?.addressLine1, business?.addressLine2, business?.city, business?.pincode].filter(Boolean).join(', ')}
              </div>
              <div className="text-slate-600">{stateName(business?.stateCode)} ({business?.stateCode})</div>
              {business?.gstin && <div className="font-medium">GSTIN: {business.gstin}</div>}
              {business?.phone && <div className="text-slate-600">Ph: {business.phone}</div>}
            </div>
            <div className="text-right">
              <div className="text-base font-bold uppercase tracking-wide text-indigo-700">
                {isTax ? 'Tax Invoice' : 'Credit Note'}
              </div>
              <div className="mt-1 font-medium">{inv.invoiceNumber}</div>
              <div className="text-slate-600">Date: {displayDate(inv.invoiceDate)}</div>
              {inv.dueDate && <div className="text-slate-600">Due: {displayDate(inv.dueDate)}</div>}
              {!active && <div className="mt-1 font-bold text-rose-600">CANCELLED</div>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-b border-slate-200 py-4">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-500">Bill to</div>
              <div className="font-medium">{inv.customerName}</div>
              {inv.customerAddress && <div className="whitespace-pre-line text-slate-600">{inv.customerAddress}</div>}
              {inv.customerGstin && <div>GSTIN: {inv.customerGstin}</div>}
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold uppercase text-slate-500">Place of supply</div>
              <div>{stateName(inv.placeOfSupplyStateCode)} ({inv.placeOfSupplyStateCode})</div>
            </div>
          </div>

          <table className="mt-4 w-full text-xs">
            <thead>
              <tr className="border-b border-slate-300 text-left">
                <th className="py-1">#</th><th>Description</th><th>HSN/SAC</th><th className="text-right">Qty</th>
                <th className="text-right">Rate</th>
                {hasDiscount && <th className="text-right">Disc.</th>}
                <th className="text-right">Taxable</th><th className="text-right">GST</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.items.map((i) => (
                <tr key={i.id} className="border-b border-slate-100 align-top">
                  <td className="py-1">{i.lineNo}</td>
                  <td>{i.description}</td>
                  <td>{i.hsnSac}</td>
                  <td className="text-right">{num(i.quantity, 3)} {i.unit}</td>
                  <td className="text-right">{num(i.unitPrice)}</td>
                  {hasDiscount && <td className="text-right">{discountLabel(i)}</td>}
                  <td className="text-right">{num(i.taxableValue)}</td>
                  <td className="text-right">{Number(i.taxRate)}%</td>
                  <td className="text-right">{num(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex justify-between gap-6">
            <div className="max-w-xs text-xs text-slate-600">
              {inv.notes && <p className="whitespace-pre-line">{inv.notes}</p>}
              {business?.bankDetails && (
                <div className="mt-3">
                  <div className="font-semibold text-slate-700">Bank details</div>
                  <p className="whitespace-pre-line">{business.bankDetails}</p>
                </div>
              )}
            </div>
            <dl className="w-64 space-y-1">
              <Line label="Taxable value" v={inv.taxableTotal} />
              {intra ? (<><Line label="CGST" v={inv.cgstTotal} /><Line label="SGST" v={inv.sgstTotal} /></>) : <Line label="IGST" v={inv.igstTotal} />}
              {Number(inv.roundOff) !== 0 && <Line label="Round off" v={inv.roundOff} />}
              <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-bold">
                <dt>Total</dt><dd>{inr(inv.grandTotal)}</dd>
              </div>
            </dl>
          </div>
          <div className="mt-10 text-right text-xs text-slate-500">For {business?.name}<br /><br /><br />Authorised signatory</div>
        </article>

        <div className="no-print space-y-6">
          <Card title="Status">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Document</span><Badge tone={active ? 'indigo' : 'slate'}>{inv.status}</Badge></div>
              {isTax && <div className="flex justify-between"><span>Payment</span><Badge tone={paymentTone(inv.paymentStatus)}>{inv.paymentStatus}</Badge></div>}
              {isTax && <div className="flex justify-between"><span>Paid</span><span className="tabular-nums">{inr(inv.amountPaid)}</span></div>}
              {isTax && <div className="flex justify-between font-medium"><span>Outstanding</span><span className="tabular-nums">{inr(outstanding)}</span></div>}
              {inv.originalInvoiceId && (
                <Link to={`/app/invoices/${inv.originalInvoiceId}`} className="block text-indigo-600 hover:underline">View original invoice</Link>
              )}
            </div>
          </Card>
          {isTax && active && outstanding > 0 && (
            <Card title="Record payment">
              <form onSubmit={recordPayment} className="space-y-3">
                <Field label="Amount"><input className={inputCls} type="number" step="0.01" min="0.01" max={outstanding} value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} required /></Field>
                <Field label="Mode">
                  <select className={inputCls} value={pay.mode} onChange={(e) => setPay((p) => ({ ...p, mode: e.target.value }))}>
                    {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Field>
                <Field label="Date"><input className={inputCls} type="date" value={pay.paidOn} onChange={(e) => setPay((p) => ({ ...p, paidOn: e.target.value }))} /></Field>
                <Field label="Reference"><input className={inputCls} value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} placeholder="UPI ref / cheque no." /></Field>
                <Button type="submit" className="w-full">Save payment</Button>
                <button type="button" className="w-full text-xs text-indigo-600 hover:underline" onClick={() => setPay((p) => ({ ...p, amount: outstanding.toFixed(2) }))}>
                  Fill full outstanding
                </button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Line({ label, v }: { label: string; v: number }) {
  return (
    <div className="flex justify-between text-slate-600">
      <dt>{label}</dt>
      <dd>{inr(v)}</dd>
    </div>
  );
}
