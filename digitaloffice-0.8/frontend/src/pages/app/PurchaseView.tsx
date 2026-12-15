import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TaxDocumentPrint } from '../../components/TaxDocumentPrint';
import { useDialogs } from '../../components/Dialog';
import { PaymentsList } from '../../components/PaymentsList';
import { useToast } from '../../components/Toast';
import { Alert, Button, Card, Field, inputCls, Spinner, StatusBadge } from '../../components/ui';
import { api, ApiError, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { inr, isoDate } from '../../lib/format';
import { PAYMENT_MODES, type InvoiceItem, type Purchase, type SupplierView } from '../../lib/types';
import { paymentTone } from './Invoices';

export default function PurchaseView() {
  const { id } = useParams();
  const { business, isManager, isOwner } = useBusiness();
  const biz = useBizPath();
  const [p, setP] = useState<Purchase | null>(null);
  const [supplier, setSupplier] = useState<SupplierView | null>(null);
  const [error, setError] = useState('');
  const [pay, setPay] = useState({ amount: '', mode: 'BANK', paidOn: isoDate(), reference: '' });
  const [saving, setSaving] = useState(false);
  const dialogs = useDialogs();
  const toast = useToast();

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
    setSaving(true);
    try {
      setP(await api<Purchase>(biz(`/purchases/${id}/payments`), { method: 'POST', body: { ...pay, amount: Number(pay.amount) } }));
      toast.success(`Payment of ${inr(Number(pay.amount))} recorded`);
      setPay((x) => ({ ...x, amount: '', reference: '' }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (overrideReason?: string) => {
    if (!overrideReason && !(await dialogs.confirm({
      title: 'Cancel this purchase?', message: 'The bill is kept as cancelled and the stock it added is reversed.',
      confirmLabel: 'Cancel purchase', cancelLabel: 'Keep purchase', danger: true,
    }))) return;
    setError('');
    try {
      setP(await api<Purchase>(biz(`/purchases/${id}/cancel`), { method: 'POST', body: { overrideReason: overrideReason ?? null } }));
      toast.success('Purchase cancelled');
    } catch (err) {
      // 409 = reversing the stock would make it negative (goods already sold). Owner may override with a reason.
      if (err instanceof ApiError && err.status === 409 && isOwner && !overrideReason) {
        const reason = await dialogs.prompt({
          title: 'Stock would go below zero',
          message: <><p>{err.message}</p><p className="mt-2">As the owner you can allow it. The reason is saved in the stock history and the audit log.</p></>,
          label: 'Reason for the override', minLength: 5, confirmLabel: 'Cancel with override', danger: true,
        });
        if (reason) return cancel(reason);
        setError(err.message);
        return;
      }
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
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}>Print / Save PDF</Button>
          {active && isManager && Number(p.amountPaid) === 0 && <Button variant="danger" onClick={() => cancel()}>Cancel purchase</Button>}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="grid min-w-0 gap-4 xl:gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 overflow-x-auto">
          <TaxDocumentPrint
            business={business}
            title="Purchase Bill"
            number={p.supplierInvoiceNumber || `PUR-${p.id}`}
            date={p.purchaseDate}
            partyLabel="Supplier (bill from)"
            partyName={supplier?.supplier.name ?? `Supplier #${p.supplierId}`}
            partyAddress={supplier?.supplier.address}
            partyGstin={supplier?.supplier.gstin}
            placeOfSupply={supplier?.supplier.stateCode}
            intra={intra}
            items={p.items.map((i, idx): InvoiceItem => ({ ...i, lineNo: idx + 1 }))}
            totals={{
              taxable: p.taxableTotal, cgst: p.cgstTotal, sgst: p.sgstTotal, igst: p.igstTotal,
              roundOff: Number(p.grandTotal) - Number(p.taxableTotal) - Number(p.taxTotal), grand: p.grandTotal,
            }}
            notes={p.notes}
            status={!active ? 'Cancelled' : undefined}
            watermark={!active ? 'Cancelled' : undefined}
          />
        </div>

        <div className="no-print space-y-6">
          <Card title="Payment">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Status</span>{active ? <StatusBadge status={p.paymentStatus} tone={paymentTone(p.paymentStatus)} /> : <StatusBadge status="CANCELLED" />}</div>
              <div className="flex justify-between"><span>Paid</span><span>{inr(p.amountPaid)}</span></div>
              <div className="flex justify-between font-medium"><span>Outstanding</span><span>{inr(outstanding)}</span></div>
              <PaymentsList<Purchase> basePath={biz(`/purchases/${p.id}`)} canReverse={isManager}
                reloadKey={`${p.amountPaid}-${p.paymentStatus}`} onReversed={setP} />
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
                <Button type="submit" className="w-full" loading={saving}>Save payment</Button>
                <button type="button" className="w-full text-xs text-indigo-600 hover:underline" onClick={() => setPay((x) => ({ ...x, amount: outstanding.toFixed(2) }))}>Fill full outstanding</button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
