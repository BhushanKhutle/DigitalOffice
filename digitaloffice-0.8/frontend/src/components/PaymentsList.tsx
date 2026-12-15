import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { displayDate, inr } from '../lib/format';
import { useDialogs } from './Dialog';
import { useToast } from './Toast';
import { Badge } from './ui';

export interface PaymentRow {
  id: number;
  amount: number;
  paidOn: string;
  mode: string;
  reference?: string;
  reversedAt?: string;
  reversalReason?: string;
  reversedBy?: string;
}

/**
 * Payments of one document (invoice / purchase / salary record) with a Reverse action for owners and admins.
 * `basePath` = API path of the document, e.g. /businesses/1/invoices/5 (payments at basePath/payments).
 * `reloadKey` - change it to reload (e.g. after a new payment). `onReversed` gets the updated document.
 */
export function PaymentsList<T>({ basePath, canReverse, reloadKey, onReversed, title = 'Payments' }: {
  basePath: string;
  canReverse: boolean;
  reloadKey?: unknown;
  onReversed: (doc: T) => void;
  title?: string;
}) {
  const [rows, setRows] = useState<PaymentRow[] | null>(null);
  const [error, setError] = useState('');
  const dialogs = useDialogs();
  const toast = useToast();

  const load = () => api<PaymentRow[]>(`${basePath}/payments`).then(setRows).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePath, reloadKey]);

  const reverse = async (p: PaymentRow) => {
    const reason = await dialogs.prompt({
      title: `Reverse payment of ${inr(p.amount)}?`,
      message: (
        <>
          <p>{displayDate(String(p.paidOn))} · {p.mode}{p.reference ? ` · ${p.reference}` : ''}</p>
          <p className="mt-2">Use this when a payment was entered by mistake. It stays in the history marked as reversed, and the balance due goes up again.</p>
        </>
      ),
      label: 'Reason',
      placeholder: 'e.g. entered twice, wrong invoice, cheque bounced',
      minLength: 5,
      confirmLabel: 'Reverse payment',
      danger: true,
    });
    if (!reason) return;
    try {
      const doc = await api<T>(`${basePath}/payments/${p.id}/reverse`, { method: 'POST', body: { reason } });
      toast.success(`Payment of ${inr(p.amount)} reversed`);
      onReversed(doc);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (error) return <p className="text-xs text-rose-600">{error}</p>;
  if (!rows || rows.length === 0) return null;

  return (
    <div className="border-t border-slate-100 pt-3">
      <div className="mb-1 text-xs font-semibold uppercase text-slate-500">{title}</div>
      <ul className="space-y-1.5 text-sm">
        {rows.map((p) => {
          const reversed = !!p.reversedAt;
          return (
            <li key={p.id} className={reversed ? 'text-slate-400' : ''}>
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className={reversed ? 'line-through' : ''}>{displayDate(String(p.paidOn))} · {p.mode}</span>
                  {p.reference && <span className="block truncate text-xs text-slate-400">{p.reference}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className={`tabular-nums ${reversed ? 'line-through' : 'font-medium'}`}>{inr(p.amount)}</span>
                  {!reversed && canReverse && (
                    <button type="button" onClick={() => reverse(p)} className="text-xs font-medium text-rose-600 hover:underline"
                      aria-label={`Reverse payment of ${inr(p.amount)} on ${displayDate(String(p.paidOn))}`}>
                      Reverse
                    </button>
                  )}
                </span>
              </div>
              {reversed && (
                <div className="mt-0.5 text-xs">
                  <Badge>Reversed</Badge> {p.reversalReason}{p.reversedBy ? ` (${p.reversedBy})` : ''}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
