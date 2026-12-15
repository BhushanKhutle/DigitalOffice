import { useEffect, useState, type FormEvent } from 'react';
import { PaymentsList } from '../../components/PaymentsList';
import { Alert, Badge, Button, Card, Field, inputCls, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { inr, isoDate, num } from '../../lib/format';
import { PAYMENT_MODES, type SalaryRecord, type SalaryView } from '../../lib/types';
import { paymentTone } from './Invoices';

export default function Salary() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [month, setMonth] = useState(isoDate().slice(0, 7));
  const [list, setList] = useState<SalaryView[] | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<SalaryView | null>(null);
  const [adj, setAdj] = useState({ advances: '0', deductions: '0', notes: '' });
  const [pay, setPay] = useState({ amount: '', mode: 'BANK', paidOn: isoDate(), reference: '' });

  const load = () => api<SalaryView[]>(biz(`/salaries?month=${month}`)).then(setList).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    if (!business) return;
    setList(null);
    setSel(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, month]);

  const generate = async () => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      setList(await api<SalaryView[]>(biz(`/salaries/generate?month=${month}`), { method: 'POST' }));
      setMsg('Salary calculated from attendance. Records with payments were left unchanged.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const select = (v: SalaryView) => {
    setSel(v);
    setAdj({ advances: String(v.record.advances), deductions: String(v.record.deductions), notes: v.record.notes ?? '' });
    setPay((p) => ({ ...p, amount: '' }));
  };

  const replace = (r: SalaryRecord) => {
    setList((l) => (l ?? []).map((x) => (x.record.id === r.id ? { ...x, record: r } : x)));
    setSel((s) => (s ? { ...s, record: r } : s));
  };

  const saveAdj = async (e: FormEvent) => {
    e.preventDefault();
    if (!sel) return;
    setError('');
    try {
      replace(await api<SalaryRecord>(biz(`/salaries/${sel.record.id}`), {
        method: 'PUT', body: { advances: Number(adj.advances || 0), deductions: Number(adj.deductions || 0), notes: adj.notes },
      }));
      setMsg('Adjustments saved.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const savePay = async (e: FormEvent) => {
    e.preventDefault();
    if (!sel) return;
    setError('');
    try {
      replace(await api<SalaryRecord>(biz(`/salaries/${sel.record.id}/payments`), { method: 'POST', body: { ...pay, amount: Number(pay.amount) } }));
      setPay((p) => ({ ...p, amount: '', reference: '' }));
      setMsg('Payment recorded.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const rows = list ?? [];
  const totals = rows.reduce((a, v) => ({
    gross: a.gross + Number(v.record.grossAmount), net: a.net + Number(v.record.netAmount), paid: a.paid + Number(v.record.amountPaid),
  }), { gross: 0, net: 0, paid: 0 });

  const exportXlsx = () => exportSheets(`salary-${month}`, [{
    name: month,
    rows: rows.map((v) => ({
      Code: v.employeeCode ?? '', Employee: v.employeeName, Designation: v.designation ?? '', 'Base salary': Number(v.record.baseSalary),
      'Days in month': v.record.daysInMonth, 'Absent days': Number(v.record.absentDays), 'Payable days': Number(v.record.payableDays),
      Gross: Number(v.record.grossAmount), Advances: Number(v.record.advances), Deductions: Number(v.record.deductions),
      Net: Number(v.record.netAmount), Paid: Number(v.record.amountPaid), Status: v.record.status, Notes: v.record.notes ?? '',
    })),
  }]);

  const balance = sel ? Number(sel.record.netAmount) - Number(sel.record.amountPaid) : 0;

  return (
    <>
      <PageHeader
        title="Salary register"
        subtitle="Gross = monthly salary x payable days / days in month. Absent = 1 day, half day = 0.5, leave is paid."
        actions={
          <>
            <input type="month" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" value={month} max={isoDate().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
            <Button onClick={generate} disabled={busy}>{busy ? 'Calculating...' : rows.length ? 'Recalculate' : 'Generate salary'}</Button>
            <Button variant="secondary" disabled={!rows.length} onClick={exportXlsx}>Export Excel</Button>
            <Button variant="secondary" disabled={!rows.length} onClick={() => window.print()}>Print</Button>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      {msg && <Alert kind="success">{msg}</Alert>}
      <Alert kind="info">PF, ESI, professional tax and TDS are not calculated. Enter them under Deductions, and review statutory payroll rules with your accountant.</Alert>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="print-area lg:col-span-2" title={`Salary for ${month}`}>
          {list === null ? <Spinner /> : (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full">
                <thead><tr><Th>Employee</Th><Th right>Payable days</Th><Th right>Gross</Th><Th right>Adv. + Ded.</Th><Th right>Net</Th><Th right>Paid</Th><Th>Status</Th></tr></thead>
                <tbody>
                  {rows.map((v) => (
                    <tr key={v.record.id} className={`cursor-pointer hover:bg-slate-50 ${sel?.record.id === v.record.id ? 'bg-indigo-50' : ''}`} onClick={() => select(v)}>
                      <Td><div className="font-medium">{v.employeeName}</div><div className="text-xs text-slate-400">{v.designation}</div></Td>
                      <Td right>{num(v.record.payableDays, 1)} / {v.record.daysInMonth}</Td>
                      <Td right>{inr(v.record.grossAmount)}</Td>
                      <Td right>{inr(Number(v.record.advances) + Number(v.record.deductions))}</Td>
                      <Td right className="font-semibold">{inr(v.record.netAmount)}</Td>
                      <Td right>{inr(v.record.amountPaid)}</Td>
                      <Td><Badge tone={paymentTone(v.record.status)}>{v.record.status}</Badge></Td>
                    </tr>
                  ))}
                  {rows.length === 0 && <tr><Td className="text-slate-400">No salary records for this month. Click "Generate salary".</Td></tr>}
                  {rows.length > 0 && (
                    <tr className="bg-slate-50 font-semibold">
                      <Td>Total</Td><Td /><Td right>{inr(totals.gross)}</Td><Td /><Td right>{inr(totals.net)}</Td><Td right>{inr(totals.paid)}</Td><Td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="no-print space-y-6">
          {!sel ? (
            <Card title="Details"><p className="text-sm text-slate-500">Select an employee row to add advances or deductions, or record a payment.</p></Card>
          ) : (
            <>
              <Card title={sel.employeeName}>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between"><dt>Base salary</dt><dd>{inr(sel.record.baseSalary)}</dd></div>
                  <div className="flex justify-between"><dt>Absent days</dt><dd>{num(sel.record.absentDays, 1)}</dd></div>
                  <div className="flex justify-between"><dt>Gross</dt><dd>{inr(sel.record.grossAmount)}</dd></div>
                  <div className="flex justify-between font-semibold"><dt>Net</dt><dd>{inr(sel.record.netAmount)}</dd></div>
                  <div className="flex justify-between"><dt>Balance to pay</dt><dd>{inr(balance)}</dd></div>
                </dl>
                <div className="mt-3">
                  <PaymentsList<SalaryRecord> basePath={biz(`/salaries/${sel.record.id}`)} canReverse
                    reloadKey={`${sel.record.id}-${sel.record.amountPaid}`} onReversed={(r) => { replace(r); setMsg('Payment reversed.'); }} />
                </div>
              </Card>
              <Card title="Advances & deductions">
                <form onSubmit={saveAdj} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Advances"><input className={inputCls} type="number" min="0" step="0.01" value={adj.advances} onChange={(e) => setAdj((a) => ({ ...a, advances: e.target.value }))} /></Field>
                    <Field label="Deductions"><input className={inputCls} type="number" min="0" step="0.01" value={adj.deductions} onChange={(e) => setAdj((a) => ({ ...a, deductions: e.target.value }))} /></Field>
                  </div>
                  <Field label="Notes"><input className={inputCls} value={adj.notes} onChange={(e) => setAdj((a) => ({ ...a, notes: e.target.value }))} maxLength={500} /></Field>
                  <Button type="submit" variant="secondary" className="w-full">Save</Button>
                </form>
              </Card>
              {balance > 0 && (
                <Card title="Pay salary">
                  <form onSubmit={savePay} className="space-y-3">
                    <Field label="Amount"><input className={inputCls} type="number" min="0.01" step="0.01" max={balance} value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} required /></Field>
                    <Field label="Mode">
                      <select className={inputCls} value={pay.mode} onChange={(e) => setPay((p) => ({ ...p, mode: e.target.value }))}>
                        {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
                      </select>
                    </Field>
                    <Field label="Date"><input className={inputCls} type="date" value={pay.paidOn} onChange={(e) => setPay((p) => ({ ...p, paidOn: e.target.value }))} /></Field>
                    <Field label="Reference"><input className={inputCls} value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} /></Field>
                    <Button type="submit" className="w-full">Record payment</Button>
                    <button type="button" className="w-full text-xs text-indigo-600 hover:underline" onClick={() => setPay((p) => ({ ...p, amount: balance.toFixed(2) }))}>Fill full balance</button>
                  </form>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
