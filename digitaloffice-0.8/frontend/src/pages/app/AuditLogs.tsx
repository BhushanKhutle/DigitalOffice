import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';

interface AuditItem {
  id: number; createdAt: string; userId: number | null; userName: string;
  userEmail?: string | null; entityType: string; entityId: number | null;
  action: string; details: string | null;
}
interface AuditResult { items: AuditItem[]; page: number; size: number; total: number; pages: number }
const PAGE_SIZE = 50;
const dateTime = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
};

export default function AuditLogs() {
  const { business, role } = useBusiness();
  const biz = useBizPath();
  const [page, setPage] = useState(0);
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState('');

  const query = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    if (entityType.trim()) p.set('entityType', entityType.trim().toUpperCase());
    if (action.trim()) p.set('action', action.trim().toUpperCase());
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    return p.toString();
  }, [page, entityType, action, from, to]);

  useEffect(() => {
    if (!business) return;
    let cancelled = false;
    setError('');
    setResult(null);
    api<AuditResult>(biz(`/audit-logs?${query}`))
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); });
    return () => { cancelled = true; };
  }, [business?.id, query]);

  const clearFilters = () => {
    setPage(0); setEntityType(''); setAction(''); setFrom(''); setTo('');
  };

  if (role !== 'OWNER') return <Alert>Audit logs are available to the business owner only.</Alert>;

  return (
    <>
      <PageHeader title="Audit Log" subtitle="Read-only history of recorded changes and financial operations." />
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm"><span className="mb-1 block text-slate-600">Entity type</span>
            <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={entityType}
              onChange={(e) => { setPage(0); setEntityType(e.target.value); }} placeholder="INVOICE, PURCHASE..." />
          </label>
          <label className="text-sm"><span className="mb-1 block text-slate-600">Action</span>
            <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={action}
              onChange={(e) => { setPage(0); setAction(e.target.value); }} placeholder="CREATED, UPDATED..." />
          </label>
          <label className="text-sm"><span className="mb-1 block text-slate-600">From</span>
            <input type="date" className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={from}
              onChange={(e) => { setPage(0); setFrom(e.target.value); }} />
          </label>
          <label className="text-sm"><span className="mb-1 block text-slate-600">To</span>
            <input type="date" className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={to}
              onChange={(e) => { setPage(0); setTo(e.target.value); }} />
          </label>
          <div className="flex items-end"><Button variant="secondary" onClick={clearFilters}>Clear filters</Button></div>
        </div>
      </Card>
      {error && <Alert>{error}</Alert>}
      {!error && !result && <Spinner />}
      {result && (
        <>
          <div className="mb-2 text-sm text-slate-500">
            {result.total.toLocaleString()} audit entries · Page {result.pages === 0 ? 0 : result.page + 1} of {result.pages}
          </div>
          <Card>
            <div className="-m-5 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr><Th>When</Th><Th>User</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
                <tbody>
                  {result.items.map((item) => (
                    <tr key={item.id} className="border-t border-slate-100 align-top">
                      <Td><span className="whitespace-nowrap">{dateTime(item.createdAt)}</span></Td>
                      <Td><div className="font-medium">{item.userName}</div><div className="text-xs text-slate-500">{item.userEmail || (item.userId ? `User #${item.userId}` : 'System')}</div></Td>
                      <Td><span className="font-medium">{item.action}</span></Td>
                      <Td><div>{item.entityType}</div><div className="text-xs text-slate-500">#{item.entityId ?? '—'}</div></Td>
                      <Td><details className="max-w-md"><summary className="cursor-pointer text-indigo-700">View details</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-2 text-xs">{item.details || 'No additional details'}</pre></details></Td>
                    </tr>
                  ))}
                  {result.items.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-sm text-slate-500">No audit entries match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="flex items-center justify-between">
            <Button variant="secondary" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</Button>
            <span className="text-sm text-slate-500">Showing {result.items.length} of {result.total}</span>
            <Button variant="secondary" disabled={page + 1 >= result.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </>
      )}
    </>
  );
}
