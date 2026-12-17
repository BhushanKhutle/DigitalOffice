import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, firstOfMonth, inr, isoDate } from '../../lib/format';

type Num = number | string;
interface Report {
  from: string; to: string;
  summary: { checkoutCount: Num; grossSales: Num; cash: Num; upi: Num; card: Num; other: Num; changeGiven: Num; shiftCount: Num; cashVariance: Num };
  payments: { mode: string; amount: Num; transactions: Num }[];
  shifts: { id: number; terminalName: string; cashierName: string; openedAt: string; closedAt?: string; status: string;
    openingCash: Num; checkoutCount: Num; sales: Num; changeGiven?: Num; expectedClosingCash?: Num; closingCash?: Num; cashVariance?: Num }[];
}
const n = (v: Num | null | undefined) => Number(v ?? 0);

export default function PosReports() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(isoDate());
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!business) return;
    let alive = true;
    setLoading(true); setError('');
    api<Report>(biz(`/pos/reports?from=${from}&to=${to}`))
      .then(r => { if (alive) setData(r); })
      .catch(e => { if (alive) setError(errorMessage(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, from, to]);

  const exportReport = () => {
    if (!data) return;
    exportSheets(`POS_Report_${data.from}_${data.to}`, [
      { name: 'Summary', rows: [data.summary as unknown as Record<string, string | number>] },
      { name: 'Payments', rows: data.payments as unknown as Record<string, string | number>[] },
      { name: 'Shifts', rows: data.shifts as unknown as Record<string, string | number>[] },
    ]);
  };

  return <div className="space-y-5">
    <PageHeader title="POS reports" subtitle="Counter sales, tender totals and cashier shift reconciliation."
      actions={<>
        <input aria-label="From date" type="date" className="min-h-10 rounded-md border border-slate-300 px-3 text-sm" value={from} max={to} onChange={e => setFrom(e.target.value)} />
        <input aria-label="To date" type="date" className="min-h-10 rounded-md border border-slate-300 px-3 text-sm" value={to} min={from} onChange={e => setTo(e.target.value)} />
        <Button variant="secondary" onClick={exportReport} disabled={!data}>Export Excel</Button>
      </>} />
    {error && <Alert>{error}</Alert>}
    {loading && !data ? <Spinner label="Loading POS reports..." /> : data && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><div className="text-xs text-slate-500">POS sales</div><div className="mt-1 text-2xl font-bold">{inr(n(data.summary.grossSales))}</div></Card>
        <Card><div className="text-xs text-slate-500">Completed checkouts</div><div className="mt-1 text-2xl font-bold">{n(data.summary.checkoutCount).toLocaleString('en-IN')}</div></Card>
        <Card><div className="text-xs text-slate-500">Change given to customers</div><div className="mt-1 text-2xl font-bold">{inr(n(data.summary.changeGiven))}</div></Card>
        <Card><div className="text-xs text-slate-500">Closed-shift cash variance</div><div className="mt-1 text-2xl font-bold">{inr(n(data.summary.cashVariance))}</div></Card>
        <Card><div className="text-xs text-slate-500">Shifts opened</div><div className="mt-1 text-2xl font-bold">{n(data.summary.shiftCount).toLocaleString('en-IN')}</div></Card>
      </div>
      <Card title="Payment mode breakdown">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([['Cash', data.summary.cash], ['UPI', data.summary.upi], ['Card', data.summary.card], ['Other', data.summary.other]] as [string, Num][]).map(([label, value]) =>
            <div key={label} className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">{label}</div><div className="mt-1 font-semibold">{inr(n(value))}</div></div>)}
        </div>
        <div className="mt-4 overflow-x-auto"><table className="w-full"><thead><tr><Th>Mode</Th><Th right>Transactions</Th><Th right>Amount</Th></tr></thead>
          <tbody>{data.payments.map(p => <tr key={p.mode}><Td>{p.mode}</Td><Td right>{n(p.transactions)}</Td><Td right>{inr(n(p.amount))}</Td></tr>)}
            {!data.payments.length && <tr><Td colSpan={3}>No payment records for this period.</Td></tr>}</tbody></table></div>
      </Card>
      <Card title="Cashier shift reconciliation">
        <div className="overflow-x-auto"><table className="w-full min-w-[900px]">
          <thead><tr><Th>Counter / cashier</Th><Th>Opened</Th><Th>Status</Th><Th right>Checkouts</Th><Th right>Sales</Th><Th right>Change given</Th><Th right>Expected cash</Th><Th right>Counted cash</Th><Th right>Variance</Th></tr></thead>
          <tbody>{data.shifts.map(s => <tr key={s.id}>
            <Td><div className="font-medium">{s.terminalName}</div><div className="text-xs text-slate-500">{s.cashierName}</div></Td>
            <Td>{displayDate(s.openedAt)}</Td><Td><Badge tone={s.status === 'OPEN' ? 'green' : 'slate'}>{s.status}</Badge></Td>
            <Td right>{n(s.checkoutCount)}</Td><Td right>{inr(n(s.sales))}</Td><Td right>{inr(n(s.changeGiven))}</Td>
            <Td right>{s.expectedClosingCash == null ? '—' : inr(n(s.expectedClosingCash))}</Td>
            <Td right>{s.closingCash == null ? '—' : inr(n(s.closingCash))}</Td><Td right>{s.cashVariance == null ? '—' : inr(n(s.cashVariance))}</Td>
          </tr>)}{!data.shifts.length && <tr><Td colSpan={9}>No cashier shifts for this period.</Td></tr>}</tbody>
        </table></div>
      </Card>
    </>}
    {!loading && !error && !data && <Alert>No POS report data available.</Alert>}
  </div>;
}
