import { useEffect, useState, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import { useDialogs } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import { Alert, Button, Card, Field, inputCls, PageHeader, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { downloadBlob } from '../../lib/files';
import { displayDate, firstOfMonth, inr, isoDate } from '../../lib/format';
import { PAYMENT_MODES, type Expense, type FinanceSummary, type Sale } from '../../lib/types';

export default function Finance() {
  const { business, isManager, canViewFinancials } = useBusiness();
  const biz = useBizPath();
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(isoDate());
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [error, setError] = useState('');
  const dialogs = useDialogs();
  const toast = useToast();

  const [sale, setSale] = useState({ saleDate: isoDate(), amount: '', paymentMode: 'CASH', description: '' });
  const [exp, setExp] = useState({ expenseDate: isoDate(), amount: '', paymentMode: 'CASH', category: '', description: '' });

  const load = () => {
    const qs = `?from=${from}&to=${to}`;
    Promise.all([
      api<Sale[]>(biz(`/finance/sales${qs}`)),
      api<Expense[]>(biz(`/finance/expenses${qs}`)),
      // Profit summary is a financial report: backend returns 403 for staff without permission.
      canViewFinancials ? api<FinanceSummary>(biz(`/finance/summary${qs}`)) : Promise.resolve(null),
    ])
      .then(([s, e, sum]) => {
        setSales(s);
        setExpenses(e);
        setSummary(sum);
      })
      .catch((e) => setError(errorMessage(e)));
  };

  useEffect(() => {
    if (!business) return;
    load();
    api<string[]>(biz('/finance/expense-categories'))
      .then((c) => {
        setCategories(c);
        setExp((x) => ({ ...x, category: x.category || c[0] || '' }));
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, from, to, canViewFinancials]);

  const addSale = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api(biz('/finance/sales'), { method: 'POST', body: { ...sale, amount: Number(sale.amount) } });
      toast.success(`Sale of ${inr(Number(sale.amount))} added`);
      setSale((s) => ({ ...s, amount: '', description: '' }));
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const addExpense = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api(biz('/finance/expenses'), { method: 'POST', body: { ...exp, amount: Number(exp.amount) } });
      toast.success(`Expense of ${inr(Number(exp.amount))} added`);
      setExp((s) => ({ ...s, amount: '', description: '' }));
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const remove = async (kind: 'sales' | 'expenses', id: number) => {
    if (!(await dialogs.confirm({
      title: kind === 'sales' ? 'Delete this sale?' : 'Delete this expense?',
      message: 'The entry is removed from the cash book and totals.', confirmLabel: 'Delete', danger: true,
    }))) return;
    try {
      await api(biz(`/finance/${kind}/${id}`), { method: 'DELETE' });
      toast.success('Entry deleted');
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const exportXlsx = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sales.map((s) => ({
      Date: s.saleDate, Amount: Number(s.amount), Mode: s.paymentMode, Description: s.description ?? '',
    }))), 'Sales');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expenses.map((x) => ({
      Date: x.expenseDate, Amount: Number(x.amount), Mode: x.paymentMode, Category: x.category, Description: x.description ?? '',
    }))), 'Expenses');
    if (summary) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary.daily.map((d) => ({
        Date: d.date, Sales: Number(d.sales), Expenses: Number(d.expenses), Net: Number(d.net),
      }))), 'Daily summary');
    }
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    downloadBlob(out, `sales-expenses_${from}_to_${to}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  };

  const stats = summary
    ? [
        ['Total sales', summary.totalSales],
        ['Cash', summary.cashSales],
        ['Digital', summary.digitalSales],
        ['Expenses', summary.totalExpenses],
        ['Profit', summary.profit],
      ] as const
    : [];

  return (
    <>
      <PageHeader
        title="Sales & Expenses"
        subtitle="Daily cash book with a simple profit view."
        actions={
          <>
            <input type="date" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
            <input type="date" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button variant="secondary" onClick={exportXlsx}>Export Excel</Button>
            <Button variant="secondary" onClick={() => window.print()}>Print</Button>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}

      <div className="print-area">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map(([label, v]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-slate-500">{label}</div>
              <div className={`mt-1 text-xl font-semibold tabular-nums ${label === 'Profit' && Number(v) < 0 ? 'text-rose-600' : ''}`}>{inr(v)}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Sales">
            <form onSubmit={addSale} className="no-print mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
              <Field label="Date"><input className={inputCls} type="date" value={sale.saleDate} onChange={(e) => setSale((s) => ({ ...s, saleDate: e.target.value }))} required /></Field>
              <Field label="Amount"><input className={inputCls} type="number" step="0.01" min="0.01" value={sale.amount} onChange={(e) => setSale((s) => ({ ...s, amount: e.target.value }))} required /></Field>
              <Field label="Mode">
                <select className={inputCls} value={sale.paymentMode} onChange={(e) => setSale((s) => ({ ...s, paymentMode: e.target.value }))}>
                  {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Note"><input className={inputCls} value={sale.description} onChange={(e) => setSale((s) => ({ ...s, description: e.target.value }))} /></Field>
              <div className="col-span-2 flex justify-end md:col-span-4"><Button type="submit">Add sale</Button></div>
            </form>
            <EntryTable
              rows={sales.map((s) => ({ id: s.id, date: s.saleDate, amount: s.amount, mode: s.paymentMode, text: s.description }))}
              onDelete={!isManager ? undefined : (id) => remove('sales', id)}
            />
          </Card>

          <Card title="Expenses">
            <form onSubmit={addExpense} className="no-print mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
              <Field label="Date"><input className={inputCls} type="date" value={exp.expenseDate} onChange={(e) => setExp((s) => ({ ...s, expenseDate: e.target.value }))} required /></Field>
              <Field label="Amount"><input className={inputCls} type="number" step="0.01" min="0.01" value={exp.amount} onChange={(e) => setExp((s) => ({ ...s, amount: e.target.value }))} required /></Field>
              <Field label="Category">
                <input className={inputCls} list="expense-cats" value={exp.category} onChange={(e) => setExp((s) => ({ ...s, category: e.target.value }))} required />
                <datalist id="expense-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Mode">
                <select className={inputCls} value={exp.paymentMode} onChange={(e) => setExp((s) => ({ ...s, paymentMode: e.target.value }))}>
                  {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <div className="col-span-2 md:col-span-3"><Field label="Note"><input className={inputCls} value={exp.description} onChange={(e) => setExp((s) => ({ ...s, description: e.target.value }))} /></Field></div>
              <div className="flex items-end justify-end"><Button type="submit">Add expense</Button></div>
            </form>
            <EntryTable
              rows={expenses.map((x) => ({ id: x.id, date: x.expenseDate, amount: x.amount, mode: x.paymentMode, text: [x.category, x.description].filter(Boolean).join(' - ') }))}
              onDelete={!isManager ? undefined : (id) => remove('expenses', id)}
            />
          </Card>
        </div>

        {summary && Object.keys(summary.expensesByCategory).length > 0 && (
          <Card title="Expenses by category" className="mt-6">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(summary.expensesByCategory).map(([k, v]) => (
                <div key={k} className="flex justify-between rounded-md bg-slate-50 px-3 py-2 text-sm"><span>{k}</span><span className="tabular-nums">{inr(v)}</span></div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

function EntryTable({ rows, onDelete }: {
  rows: { id: number; date: string; amount: number; mode: string; text?: string }[];
  onDelete?: (id: number) => void;
}) {
  return (
    <div className="-mx-5 max-h-96 overflow-y-auto">
      <table className="w-full">
        <thead><tr><Th>Date</Th><Th>Details</Th><Th>Mode</Th><Th right>Amount</Th><Th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">{displayDate(r.date)}</Td>
              <Td>{r.text}</Td>
              <Td>{r.mode}</Td>
              <Td right>{inr(r.amount)}</Td>
              <Td right>{onDelete && <button type="button" className="no-print text-xs text-rose-600 hover:underline" aria-label={`Delete entry of ${displayDate(r.date)}`} onClick={() => onDelete(r.id)}>Delete</button>}</Td>
            </tr>
          ))}
          {rows.length === 0 && <tr><Td className="text-slate-400">No entries in this period.</Td></tr>}
        </tbody>
      </table>
    </div>
  );
}
