import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, Field, inputCls, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr } from '../../lib/format';

interface Unpaid {
  id: number; invoiceNumber: string; invoiceDate: string; dueDate?: string; customerName: string;
  phone?: string; email?: string; grandTotal: number; amountPaid: number; outstanding: number; daysOverdue: number;
}

const TEMPLATE_KEY = 'do_reminder_template';
const DEFAULT_TEMPLATE =
  'Dear {customer},\n\nThis is a gentle reminder that invoice {invoice} dated {date} has an outstanding balance of {amount}{due}.\n\nKindly arrange the payment at your earliest convenience. Please ignore this message if already paid.\n\nThank you,\n{business}';

/** WhatsApp needs digits with country code; assume India (+91) for 10-digit numbers. */
function waNumber(phone?: string): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith('91')) return d;
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`;
  return d.length >= 11 ? d : null;
}

export default function Reminders() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [rows, setRows] = useState<Unpaid[] | null>(null);
  const [error, setError] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(true);
  const [template, setTemplate] = useState(() => localStorage.getItem(TEMPLATE_KEY) || DEFAULT_TEMPLATE);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!business) return;
    api<Unpaid[]>(biz('/reports/unpaid-invoices')).then(setRows).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const shown = useMemo(() => (rows ?? []).filter((r) => !overdueOnly || (r.dueDate ? r.daysOverdue > 0 : r.daysOverdue > 15)), [rows, overdueOnly]);
  const total = shown.reduce((a, r) => a + Number(r.outstanding), 0);

  const message = (r: Unpaid) =>
    template
      .split('{customer}').join(r.customerName)
      .split('{invoice}').join(r.invoiceNumber)
      .split('{date}').join(displayDate(r.invoiceDate))
      .split('{amount}').join(inr(r.outstanding))
      .split('{due}').join(r.dueDate ? ` (due on ${displayDate(r.dueDate)})` : '')
      .split('{business}').join(business?.name ?? '');

  const saveTemplate = () => {
    localStorage.setItem(TEMPLATE_KEY, template);
    setEditing(false);
  };

  return (
    <>
      <PageHeader
        title="Payment reminders"
        subtitle={`Unpaid invoices with a one-click WhatsApp or email reminder. Showing ${shown.length} invoices, ${inr(total)} outstanding.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditing((e) => !e)}>{editing ? 'Close template' : 'Edit message'}</Button>
            <Button variant="secondary" disabled={!shown.length} onClick={() => exportSheets('outstanding-invoices', [{
              name: 'Outstanding',
              rows: shown.map((r) => ({ Invoice: r.invoiceNumber, Date: r.invoiceDate, Due: r.dueDate ?? '', Customer: r.customerName,
                Phone: r.phone ?? '', Email: r.email ?? '', Total: Number(r.grandTotal), Paid: Number(r.amountPaid),
                Outstanding: Number(r.outstanding), 'Days overdue': r.daysOverdue })),
            }])}>Export Excel</Button>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      {editing && (
        <Card title="Reminder message" className="mb-6">
          <Field label="Template" hint="Placeholders: {customer} {invoice} {date} {amount} {due} {business}. Saved in this browser.">
            <textarea className={inputCls} rows={8} value={template} onChange={(e) => setTemplate(e.target.value)} />
          </Field>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTemplate(DEFAULT_TEMPLATE)}>Reset</Button>
            <Button onClick={saveTemplate}>Save</Button>
          </div>
        </Card>
      )}
      <Card title="Unpaid invoices" actions={
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
          Overdue only (past due date, or older than 15 days if no due date)
        </label>
      }>
        {rows === null ? <Spinner /> : (
          <div className="-m-5 overflow-x-auto">
            <table className="w-full">
              <thead><tr><Th>Invoice</Th><Th>Customer</Th><Th>Due</Th><Th right>Outstanding</Th><Th>Overdue</Th><Th>Remind</Th></tr></thead>
              <tbody>
                {shown.map((r) => {
                  const wa = waNumber(r.phone);
                  const text = message(r);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <Td><Link to={`/app/invoices/${r.id}`} className="font-medium text-indigo-700 hover:underline">{r.invoiceNumber}</Link>
                        <div className="text-xs text-slate-400">{displayDate(r.invoiceDate)}</div></Td>
                      <Td>{r.customerName}<div className="text-xs text-slate-400">{r.phone}</div></Td>
                      <Td>{displayDate(r.dueDate) || '-'}</Td>
                      <Td right className="font-semibold">{inr(r.outstanding)}</Td>
                      <Td>{r.daysOverdue > 0 ? <Badge tone={r.daysOverdue > 30 ? 'red' : 'amber'}>{r.daysOverdue} days</Badge> : <Badge tone="green">Not due</Badge>}</Td>
                      <Td>
                        <div className="flex gap-2 text-xs">
                          {wa ? (
                            <a className="rounded bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-700" target="_blank" rel="noreferrer"
                              href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`}>WhatsApp</a>
                          ) : <span className="rounded bg-slate-100 px-2 py-1 text-slate-400" title="No valid phone on the customer record">WhatsApp</span>}
                          {r.email ? (
                            <a className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                              href={`mailto:${r.email}?subject=${encodeURIComponent(`Payment reminder: ${r.invoiceNumber}`)}&body=${encodeURIComponent(text)}`}>Email</a>
                          ) : <span className="rounded border border-slate-200 px-2 py-1 text-slate-400" title="No email on the customer record">Email</span>}
                          <button className="rounded border border-slate-300 px-2 py-1 text-slate-700 hover:bg-slate-50"
                            onClick={() => navigator.clipboard?.writeText(text)}>Copy</button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
                {shown.length === 0 && <tr><Td className="text-slate-400">Nothing outstanding.</Td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">
        Reminders open in WhatsApp or your email app with the message pre-filled. Nothing is sent automatically, and contact details come from the customer master.
      </p>
    </>
  );
}
