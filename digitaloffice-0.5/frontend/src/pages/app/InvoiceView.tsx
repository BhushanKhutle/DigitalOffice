import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { TaxDocumentPrint } from '../../components/TaxDocumentPrint';
import { Alert, Badge, Button, Card, Field, inputCls } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { inr, isoDate } from '../../lib/format';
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

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0 overflow-x-auto">
          <TaxDocumentPrint
            business={business}
            title={isTax ? 'Tax Invoice' : 'Credit Note'}
            number={inv.invoiceNumber}
            date={inv.invoiceDate}
            extraDates={[['Due date', inv.dueDate]]}
            partyLabel="Bill to"
            partyName={inv.customerName}
            partyAddress={inv.customerAddress}
            partyGstin={inv.customerGstin}
            placeOfSupply={inv.placeOfSupplyStateCode}
            intra={intra}
            items={inv.items}
            totals={{
              subtotal: inv.subtotal, discount: inv.discountTotal, taxable: inv.taxableTotal, cgst: inv.cgstTotal,
              sgst: inv.sgstTotal, igst: inv.igstTotal, roundOff: inv.roundOff, grand: inv.grandTotal,
            }}
            notes={inv.notes}
            status={!active ? 'Cancelled' : undefined}
            watermark={!active ? 'Cancelled' : undefined}
          />
        </div>

        <div className="no-print space-y-6">
          <Card title="Status">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Document</span><Badge tone={active ? 'indigo' : 'slate'}>{inv.status}</Badge></div>
              {isTax && <div className="flex justify-between"><span>Payment</span><Badge tone={paymentTone(inv.paymentStatus)}>{inv.paymentStatus}</Badge></div>}
              {isTax && <div className="flex justify-between"><span>Paid</span><span className="tabular-nums">{inr(inv.amountPaid)}</span></div>}
              {isTax && <div className="flex justify-between font-medium"><span>Outstanding</span><span className="tabular-nums">{inr(outstanding)}</span></div>}
              <Link to="/app/business#layout" className="block pt-2 text-xs text-indigo-600 hover:underline">Change logo / invoice layout</Link>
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
