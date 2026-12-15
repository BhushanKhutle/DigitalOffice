import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { isoDate } from '../../lib/format';
import type { AttendanceStatus, Employee, MonthlyAttendanceRow } from '../../lib/types';

const STATUSES: { v: AttendanceStatus; label: string; short: string; cls: string }[] = [
  { v: 'PRESENT', label: 'Present', short: 'P', cls: 'bg-emerald-600 text-white' },
  { v: 'ABSENT', label: 'Absent', short: 'A', cls: 'bg-rose-600 text-white' },
  { v: 'LEAVE', label: 'Leave', short: 'L', cls: 'bg-amber-500 text-white' },
  { v: 'HALF_DAY', label: 'Half day', short: 'H', cls: 'bg-sky-600 text-white' },
];
const SHORT: Record<string, string> = Object.fromEntries(STATUSES.map((s) => [s.v, s.short]));

export default function Attendance() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [tab, setTab] = useState<'daily' | 'monthly'>('daily');
  const [date, setDate] = useState(isoDate());
  const [month, setMonth] = useState(isoDate().slice(0, 7));
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [marks, setMarks] = useState<Record<number, AttendanceStatus>>({});
  const [summary, setSummary] = useState<{ month: string; daysInMonth: number; rows: MonthlyAttendanceRow[] } | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!business) return;
    api<Employee[]>(biz('/employees')).then((l) => setEmployees(l.filter((e) => e.active))).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  useEffect(() => {
    if (!business || tab !== 'daily') return;
    setMsg('');
    api<{ employeeId: number; status: AttendanceStatus }[]>(biz(`/attendance?date=${date}`))
      .then((rows) => setMarks(Object.fromEntries(rows.map((r) => [r.employeeId, r.status]))))
      .catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, date, tab]);

  useEffect(() => {
    if (!business || tab !== 'monthly') return;
    api<typeof summary>(biz(`/attendance/summary?month=${month}`)).then(setSummary).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, month, tab]);

  const visible = (employees ?? []).filter((e) => !e.joiningDate || e.joiningDate <= date);

  const markAll = (s: AttendanceStatus) => setMarks(Object.fromEntries(visible.map((e) => [e.id, s])));

  const save = async () => {
    const entries = Object.entries(marks).map(([employeeId, status]) => ({ employeeId: Number(employeeId), status }));
    if (!entries.length) {
      setError('Mark at least one employee.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api(biz('/attendance'), { method: 'PUT', body: { date, entries } });
      setMsg(`Attendance saved for ${entries.length} employee(s).`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const exportMonth = () => {
    if (!summary) return;
    const days = Array.from({ length: summary.daysInMonth }, (_, i) => i + 1);
    exportSheets(`attendance-${summary.month}`, [{
      name: summary.month,
      rows: summary.rows.map((r) => ({
        Code: r.employeeCode ?? '', Name: r.name,
        ...Object.fromEntries(days.map((d) => [String(d), SHORT[r.days[String(d)]] ?? ''])),
        Present: r.present, Absent: r.absent, Leave: r.leave, 'Half day': r.halfDay, Unmarked: r.unmarked,
      })),
    }]);
  };

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle="Mark daily attendance and review the monthly register."
        actions={
          <div className="flex w-full rounded-md border border-slate-300 bg-white p-0.5 text-sm sm:w-auto">
            {(['daily', 'monthly'] as const).map((t) => (
              <button key={t} onClick={() => { setTab(t); setError(''); }} className={`min-h-10 rounded px-3 py-2 ${tab === t ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>
                {t === 'daily' ? 'Daily' : 'Monthly register'}
              </button>
            ))}
          </div>
        }
      />
      {error && <Alert>{error}</Alert>}
      {msg && <Alert kind="success">{msg}</Alert>}

      {employees !== null && employees.length === 0 && (
        <Alert kind="info">No active employees. <Link to="/app/employees" className="underline">Add employees</Link> first.</Alert>
      )}

      {tab === 'daily' ? (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              Date
              <input type="date" className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-base font-normal sm:text-sm" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value)} />
            </span>
          }
          actions={
            <>
              <Button variant="secondary" onClick={() => markAll('PRESENT')}>All present</Button>
              <Button onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save attendance'}</Button>
            </>
          }
        >
          {employees === null ? <Spinner /> : (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full">
                <thead><tr><Th>Employee</Th><Th>Status</Th></tr></thead>
                <tbody>
                  {visible.map((e) => (
                    <tr key={e.id}>
                      <Td><div className="font-medium">{e.name}</div><div className="text-xs text-slate-400">{[e.employeeCode, e.designation].filter(Boolean).join(' · ')}</div></Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {STATUSES.map((s) => (
                            <button key={s.v} type="button" onClick={() => setMarks((m) => ({ ...m, [e.id]: s.v }))}
                              className={`rounded-md border px-3 py-1 text-xs font-medium ${marks[e.id] === s.v ? s.cls + ' border-transparent' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              Month
              <input type="month" className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-base font-normal sm:text-sm" value={month} max={isoDate().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} />
            </span>
          }
          actions={<Button variant="secondary" onClick={exportMonth} disabled={!summary?.rows.length}>Export Excel</Button>}
        >
          {!summary ? <Spinner /> : (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <Th>Employee</Th>
                    {Array.from({ length: summary.daysInMonth }, (_, i) => <th key={i} className="border-b border-slate-200 px-1 py-2 text-center font-medium text-slate-500">{i + 1}</th>)}
                    <Th right>P</Th><Th right>A</Th><Th right>L</Th><Th right>H</Th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.map((r) => (
                    <tr key={r.employeeId}>
                      <Td className="whitespace-nowrap font-medium">{r.name}</Td>
                      {Array.from({ length: summary.daysInMonth }, (_, i) => {
                        const s = r.days[String(i + 1)];
                        const st = STATUSES.find((x) => x.v === s);
                        return <td key={i} className="border-b border-slate-100 px-0.5 py-1 text-center">
                          {st ? <span className={`inline-block w-5 rounded ${st.cls}`}>{st.short}</span> : <span className="text-slate-300">·</span>}
                        </td>;
                      })}
                      <Td right>{r.present}</Td><Td right>{r.absent}</Td><Td right>{r.leave}</Td><Td right>{r.halfDay}</Td>
                    </tr>
                  ))}
                  {summary.rows.length === 0 && <tr><Td className="text-slate-400">No data.</Td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
