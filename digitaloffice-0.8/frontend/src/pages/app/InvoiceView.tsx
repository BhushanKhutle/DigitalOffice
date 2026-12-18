import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CreditNoteDialog } from '../../components/CreditNoteDialog';
import { useDialogs } from '../../components/Dialog';
import { PaymentsList } from '../../components/PaymentsList';
import { useToast } from '../../components/Toast';
import { TaxDocumentPrint } from '../../components/TaxDocumentPrint';
import { Alert, Badge, Button, Card, Field, inputCls, Spinner, StatusBadge } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { inr, isoDate } from '../../lib/format';
import { PAYMENT_MODES, type Invoice, type InvoiceSummary } from '../../lib/types';
import { paymentTone } from './Invoices';

export default function InvoiceView() {
  const { id } = useParams();
  const { business, isManager } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [error, setError] = useState('');
  const [pay, setPay] = useState({ amount: '', mode: 'UPI', paidOn: isoDate(), reference: '' });
  const [crediting, setCrediting] = useState(false);
  const [creditNotes, setCreditNotes] = useState<InvoiceSummary[]>([]);
  const [saving, setSaving] = useState(false);
  const dialogs = useDialogs();
  const toast = useToast();

  useEffect(() => {
    if (!business || !id) return;
    api<Invoice>(biz(`/invoices/${id}`)).then(setInv).catch((e) => setError(errorMessage(e)));
    api<InvoiceSummary[]>(biz(`/invoices/${id}/credit-notes`)).then(setCreditNotes).catch(() => setCreditNotes([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, business?.id]);

  useEffect(() => {
    if (!inv || searchParams.get('print') !== '1') return;
    const returnTo = searchParams.get('returnTo');
    const afterPrint = () => {
      if (returnTo === 'pos-billing') navigate('/app/invoices', { replace: true });
    };
    window.addEventListener('afterprint', afterPrint);
    const timer = window.setTimeout(() => window.print(), 600);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', afterPrint);
    };
  }, [inv, searchParams, navigate]);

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

  const recordPayment = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      setInv(await api<Invoice>(biz(`/invoices/${id}/payments`), { method: 'POST', body: { ...pay, amount: Number(pay.amount) } }));
      toast.success(`Payment of ${inr(Number(pay.amount))} recorded`);
      setPay((p) => ({ ...p, amount: '', reference: '' }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!inv) return error ? <Alert>{error}</Alert> : <Spinner label="Loading invoice..." />;

  const isTax = inv.invoiceType === 'TAX_INVOICE';
  const active = inv.status !== 'CANCELLED';
  const credited = Number(inv.creditedTotal ?? 0);
  // Server value when available (total - paid - credited); fallback for older responses.
  const outstanding = inv.outstanding != null ? Number(inv.outstanding) : Math.max(0, Number(inv.grandTotal) - Number(inv.amountPaid) - credited);
  const creditStatus = inv.creditStatus ?? 'NONE';
  const intra = inv.supplyType === 'INTRA';

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/app/invoices" className="text-sm text-indigo-600 hover:underline">&larr; All invoices</Link>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>Print / Save PDF</Button>
          {isTax && <Button variant="secondary" onClick={() => navigate(`/app/invoices/new?from=${inv.id}`)}>Duplicate</Button>}
          {isTax && active && isManager && creditStatus !== 'FULL' && (
            <Button variant="secondary" onClick={() => setCrediting(true)}>Credit note</Button>
          )}
          {isTax && active && isManager && Number(inv.amountPaid) === 0 && credited === 0 && (
            <Button variant="danger" onClick={async () => {
              if (await dialogs.confirm({ title: `Cancel ${inv.invoiceNumber}?`, message: 'The invoice is kept as cancelled and its stock is restored. This cannot be undone.',
                confirmLabel: 'Cancel invoice', cancelLabel: 'Keep invoice', danger: true })) {
                act(() => api<Invoice>(biz(`/invoices/${inv.id}/cancel`), { method: 'POST' }));
              }
            }}>
              Cancel invoice
            </Button>
          )}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}

      <div className="grid min-w-0 gap-4 xl:gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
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
            status={!active ? 'Cancelled' : creditStatus === 'FULL' ? 'Fully credited' : undefined}
            watermark={!active ? 'Cancelled' : undefined}
          />
        </div>
        {crediting && (
          <CreditNoteDialog
            invoice={inv}
            basePath={biz(`/invoices/${inv.id}`)}
            onClose={() => setCrediting(false)}
            onCreated={(cn) => navigate(`/app/invoices/${cn.id}`)}
          />
        )}

        <div className="no-print space-y-6">
          <Card title="Status">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Document</span><StatusBadge status={inv.status} /></div>
              {isTax && <div className="flex justify-between"><span>Payment</span><StatusBadge status={inv.paymentStatus} tone={paymentTone(inv.paymentStatus)} /></div>}
              {isTax && <div className="flex justify-between"><span>Paid</span><span className="tabular-nums">{inr(inv.amountPaid)}</span></div>}
              {isTax && credited > 0 && (
                <div className="flex justify-between">
                  <span>Credited <Badge tone={creditStatus === 'FULL' ? 'slate' : 'amber'}>{creditStatus === 'FULL' ? 'Fully' : 'Partly'}</Badge></span>
                  <span className="tabular-nums">{inr(credited)}</span>
                </div>
              )}
              {isTax && <div className="flex justify-between font-medium"><span>Outstanding</span><span className="tabular-nums">{inr(outstanding)}</span></div>}
              {inv.creditReason && <div className="text-xs text-slate-500">Reason: {inv.creditReason}</div>}
              {isTax && (
                <PaymentsList<Invoice> basePath={biz(`/invoices/${inv.id}`)} canReverse={isManager}
                  reloadKey={`${inv.amountPaid}-${inv.paymentStatus}`} onReversed={setInv} />
              )}
              {creditNotes.length > 0 && (
                <div className="border-t border-slate-100 pt-2">
                  <div className="text-xs font-semibold uppercase text-slate-500">Credit notes</div>
                  {creditNotes.map((c) => (
                    <Link key={c.id} to={`/app/invoices/${c.id}`} className="flex justify-between text-indigo-600 hover:underline">
                      <span>{c.invoiceNumber}</span><span className="tabular-nums">{inr(c.grandTotal)}</span>
                    </Link>
                  ))}
                </div>
              )}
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
                <Button type="submit" className="w-full" loading={saving}>Save payment</Button>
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
