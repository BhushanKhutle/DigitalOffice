import { useEffect, useMemo, useRef, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { inr, num } from '../lib/format';
import type { CreditableLine, Invoice } from '../lib/types';
import { Alert, Button, Field, inputCls, Spinner } from './ui';

/** Random id per dialog: resubmitting (double click, retry after timeout) returns the same credit note. */
function newRequestId() {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Partial or full credit note. Each line shows how much is left to credit; the server re-checks everything
 * inside a lock, so this dialog can never over-credit even if two people use it at the same time.
 */
export function CreditNoteDialog({ invoice, basePath, onClose, onCreated }: {
  invoice: Invoice;
  basePath: string; // e.g. /businesses/1/invoices/5
  onClose: () => void;
  onCreated: (creditNote: Invoice) => void;
}) {
  const [lines, setLines] = useState<CreditableLine[] | null>(null);
  const [qty, setQty] = useState<Record<number, string>>({});
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(newRequestId());

  useEffect(() => {
    api<CreditableLine[]>(`${basePath}/creditable`)
      .then((ls) => {
        setLines(ls);
        setQty(Object.fromEntries(ls.map((l) => [l.invoiceItemId, l.remainingQuantity > 0 ? String(Number(l.remainingQuantity)) : '0'])));
      })
      .catch((e) => setError(errorMessage(e)));
  }, [basePath]);

  const selected = useMemo(
    () => (lines ?? [])
      .map((l) => ({ l, q: Number(qty[l.invoiceItemId] || 0) }))
      .filter((x) => x.q > 0),
    [lines, qty],
  );
  const invalid = selected.find((x) => x.q > Number(x.l.remainingQuantity));
  // Estimate only; the server computes exact amounts (proportional to quantity).
  const estimate = selected.reduce((a, x) =>
    a + (Number(x.l.remainingQuantity) > 0 ? (Number(x.l.remainingTotal) * x.q) / Number(x.l.remainingQuantity) : 0), 0);
  const anyStocked = selected.some((x) => x.l.stocked);
  const isFull = !!lines && lines.every((l) => Number(qty[l.invoiceItemId] || 0) >= Number(l.remainingQuantity));

  const submit = async () => {
    if (!selected.length) {
      setError('Enter a quantity for at least one line.');
      return;
    }
    if (reason.trim().length < 3) {
      setError('Please enter the reason for the credit note.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const cn = await api<Invoice>(`${basePath}/credit-note`, {
        method: 'POST',
        body: {
          lines: selected.map((x) => ({ invoiceItemId: x.l.invoiceItemId, quantity: x.q })),
          reason: reason.trim(),
          clientRequestId: requestId.current,
          restock,
        },
      });
      onCreated(cn);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false); // keep the same requestId so a retry cannot create a second note
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={busy ? undefined : onClose}>
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">Credit note for {invoice.invoiceNumber}</h2>
        <p className="mt-1 text-sm text-slate-500">
          Choose how much of each line to credit. Already credited: {inr(invoice.creditedTotal ?? 0)} of {inr(invoice.grandTotal)}.
        </p>
        {error && <div className="mt-3"><Alert>{error}</Alert></div>}
        {!lines ? <Spinner /> : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-slate-500">
                    <th className="py-1">Item</th><th className="py-1 text-right">Invoiced</th><th className="py-1 text-right">Credited</th>
                    <th className="py-1 text-right">Left</th><th className="py-1 text-right">Credit now</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const left = Number(l.remainingQuantity);
                    const over = Number(qty[l.invoiceItemId] || 0) > left;
                    return (
                      <tr key={l.invoiceItemId} className="border-t border-slate-100">
                        <td className="py-2">{l.lineNo}. {l.description}</td>
                        <td className="py-2 text-right tabular-nums">{num(l.quantity, 3)} {l.unit}</td>
                        <td className="py-2 text-right tabular-nums">{num(l.creditedQuantity, 3)}</td>
                        <td className="py-2 text-right tabular-nums">{num(left, 3)}</td>
                        <td className="w-28 py-2 pl-2">
                          <input className={`${inputCls} text-right ${over ? 'border-rose-400' : ''}`} type="number" step="0.001" min="0" max={left}
                            disabled={left <= 0} value={qty[l.invoiceItemId] ?? ''} aria-label={`Credit quantity for ${l.description}`}
                            onChange={(e) => setQty((q) => ({ ...q, [l.invoiceItemId]: e.target.value }))} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {invalid && <div className="mt-2 text-sm text-rose-600">"{invalid.l.description}": only {num(invalid.l.remainingQuantity, 3)} left to credit.</div>}

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="Reason *" hint="Printed on the credit note">
                <input className={inputCls} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Goods returned (damaged), price difference" />
              </Field>
              <div className="space-y-2 pt-5 text-sm">
                {anyStocked && (
                  <label className="flex items-start gap-2">
                    <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="mt-0.5" />
                    <span>Goods were returned: <b>add the credited quantities back to stock</b></span>
                  </label>
                )}
                <div className="text-slate-600">Approx. credit value: <b className="tabular-nums">{inr(estimate)}</b>{isFull && ' (completes the invoice)'}</div>
              </div>
            </div>
          </>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !lines || !selected.length || !!invalid}>
            {busy ? 'Creating...' : 'Create credit note'}
          </Button>
        </div>
      </div>
    </div>
  );
}
