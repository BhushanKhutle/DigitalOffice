import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Pager, usePaged } from '../../components/Pager';
import { useToast } from '../../components/Toast';
import { Alert, Button, Card, EmptyState, Field, inputCls, PageHeader, SkeletonRows, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr } from '../../lib/format';
import { STATES, stateName } from '../../lib/states';
import type { PurchaseSummary, Supplier, SupplierView } from '../../lib/types';

type Form = Omit<Supplier, 'id'>;
const empty: Form = { name: '', gstin: '', phone: '', email: '', address: '', stateCode: '' };

export default function Suppliers() {
  const { business, canViewFinancials } = useBusiness();
  const biz = useBizPath();
  const [list, setList] = useState<SupplierView[] | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [editId, setEditId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<SupplierView | null>(null);
  const [history, setHistory] = useState<PurchaseSummary[]>([]);
  const [payments, setPayments] = useState<{ id: number; amount: number; paidOn: string; mode: string; reference?: string; reversedAt?: string; reversalReason?: string }[]>([]);
  const toast = useToast();

  const load = () => fetchAllPages<SupplierView>(biz('/suppliers/page')).then(setList).catch((e) => { setList((l) => l ?? []); setError(errorMessage(e)); });
  useEffect(() => {
    if (business) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (editId) await api(biz(`/suppliers/${editId}`), { method: 'PUT', body: form });
      else await api(biz('/suppliers'), { method: 'POST', body: form });
      toast.success(editId ? `${form.name} updated` : `${form.name} added`);
      setForm(empty);
      setEditId(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const open = (s: SupplierView) => {
    setSelected(s);
    if (!canViewFinancials) return; // purchase history and payments are restricted (backend 403)
    api<PurchaseSummary[]>(biz(`/purchases?supplierId=${s.supplier.id}`)).then(setHistory).catch(() => setHistory([]));
    api<typeof payments>(biz(`/suppliers/${s.supplier.id}/payments`)).then(setPayments).catch(() => setPayments([]));
  };

  const edit = (s: Supplier) => {
    setEditId(s.id);
    setForm({ name: s.name, gstin: s.gstin ?? '', phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', stateCode: s.stateCode ?? '' });
  };

  const filtered = (list ?? []).filter((s) => `${s.supplier.name} ${s.supplier.gstin ?? ''} ${s.supplier.phone ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const paged = usePaged(filtered, 20);
  // Totals are null for users without financial permission.
  const totalOutstanding = (list ?? []).reduce((a, s) => a + Number(s.outstanding ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle={canViewFinancials
          ? `Supplier master with purchase history and outstanding payables. Total payable: ${inr(totalOutstanding)}`
          : 'Supplier contact details.'}
        actions={
          <>
            <Button variant="secondary" disabled={!list?.length} onClick={() => exportSheets('suppliers', [{
              name: 'Suppliers',
              rows: (list ?? []).map((s) => ({ Name: s.supplier.name, GSTIN: s.supplier.gstin ?? '', State: stateName(s.supplier.stateCode),
                Phone: s.supplier.phone ?? '', Email: s.supplier.email ?? '',
                ...(canViewFinancials ? { 'Total purchases': Number(s.totalPurchases ?? 0), Outstanding: Number(s.outstanding ?? 0) } : {}) })),
            }])}>Export Excel</Button>
            {canViewFinancials && <Link to="/app/purchases/new"><Button>New purchase</Button></Link>}
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit}>
          <Card title={editId ? 'Edit supplier' : 'Add supplier'}>
            <div className="space-y-3">
              <Field label="Name *"><input className={inputCls} value={form.name} onChange={set('name')} required maxLength={200} /></Field>
              <Field label="GSTIN">
                <input className={inputCls} value={form.gstin} maxLength={15} onChange={(e) => {
                  const g = e.target.value.toUpperCase();
                  setForm((f) => ({ ...f, gstin: g, stateCode: /^\d{2}/.test(g) ? g.slice(0, 2) : f.stateCode }));
                }} />
              </Field>
              <Field label="State" hint="Same state as your business: CGST+SGST input tax; otherwise IGST">
                <select className={inputCls} value={form.stateCode} onChange={set('stateCode')}>
                  <option value="">Same as business</option>
                  {STATES.map((s) => <option key={s.code} value={s.code}>{s.code} - {s.name}</option>)}
                </select>
              </Field>
              <Field label="Phone"><input className={inputCls} value={form.phone} onChange={set('phone')} /></Field>
              <Field label="Email"><input className={inputCls} type="email" value={form.email} onChange={set('email')} /></Field>
              <Field label="Address"><textarea className={inputCls} rows={3} value={form.address} onChange={set('address')} /></Field>
              <div className="flex justify-end gap-2">
                {editId && <Button variant="secondary" onClick={() => { setEditId(null); setForm(empty); }}>Cancel</Button>}
                <Button type="submit">{editId ? 'Save' : 'Add supplier'}</Button>
              </div>
            </div>
          </Card>
        </form>

        <div className="space-y-6 lg:col-span-2">
          <Card title={`${filtered.length} suppliers`} actions={
            <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          }>
            {(
              <div className="-m-5 touch-pan-x overscroll-x-contain overflow-x-auto" aria-busy={list === null}>
                <table className="w-full min-w-[680px]">
                  <thead className="sticky top-0 bg-white"><tr><Th>Name</Th><Th>GSTIN</Th><Th>State</Th>{canViewFinancials && <><Th right>Purchases</Th><Th right>Outstanding</Th></>}<Th /></tr></thead>
                  <tbody>
                    {list === null && <SkeletonRows cols={canViewFinancials ? 6 : 4} />}
                    {paged.slice.map((s) => (
                      <tr key={s.supplier.id} className={`cursor-pointer hover:bg-slate-50 ${selected?.supplier.id === s.supplier.id ? 'bg-indigo-50' : ''}`} onClick={() => open(s)}>
                        <Td className="font-medium">{s.supplier.name}</Td>
                        <Td>{s.supplier.gstin}</Td>
                        <Td>{stateName(s.supplier.stateCode)}</Td>
                        {canViewFinancials && <>
                          <Td right>{inr(s.totalPurchases ?? 0)}</Td>
                          <Td right className={Number(s.outstanding ?? 0) > 0 ? 'font-semibold text-rose-600' : ''}>{inr(s.outstanding ?? 0)}</Td>
                        </>}
                        <Td right><button type="button" className="text-xs font-medium text-indigo-600 hover:underline" aria-label={`Edit ${s.supplier.name}`}
                          onClick={(e) => { e.stopPropagation(); edit(s.supplier); }}>Edit</button></Td>
                      </tr>
                    ))}
                    {list !== null && filtered.length === 0 && (
                      <tr><td colSpan={canViewFinancials ? 6 : 4}>
                        {list.length === 0
                          ? <EmptyState icon="truck" title="No suppliers yet" text="Add your suppliers with the form to record purchase bills against them." />
                          : <p className="px-3 py-6 text-center text-sm text-slate-400">No suppliers match "{q}".</p>}
                      </td></tr>
                    )}
                  </tbody>
                </table>
                <Pager {...paged} />
              </div>
            )}
          </Card>

          {selected && canViewFinancials && (
            <Card title={`History: ${selected.supplier.name}`}>
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">Purchases</h3>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {history.map((p) => (
                      <li key={p.id} className="flex justify-between py-1.5">
                        <Link to={`/app/purchases/${p.id}`} className="text-indigo-600 hover:underline">
                          {displayDate(p.purchaseDate)} {p.supplierInvoiceNumber ? `· ${p.supplierInvoiceNumber}` : ''}
                        </Link>
                        <span className={p.status === 'CANCELLED' ? 'text-slate-400 line-through' : ''}>{inr(p.grandTotal)}</span>
                      </li>
                    ))}
                    {history.length === 0 && <li className="py-1.5 text-slate-400">No purchases.</li>}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">Payments</h3>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {payments.map((p) => (
                      <li key={p.id} className={`flex justify-between gap-2 py-1.5 ${p.reversedAt ? 'text-slate-400' : ''}`}>
                        <span>
                          <span className={p.reversedAt ? 'line-through' : ''}>{displayDate(String(p.paidOn))} · {p.mode}{p.reference ? ` · ${p.reference}` : ''}</span>
                          {p.reversedAt && <span className="block text-xs">Reversed: {p.reversalReason}</span>}
                        </span>
                        <span className={p.reversedAt ? 'line-through' : ''}>{inr(p.amount)}</span>
                      </li>
                    ))}
                    {payments.length === 0 && <li className="py-1.5 text-slate-400">No payments.</li>}
                  </ul>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
