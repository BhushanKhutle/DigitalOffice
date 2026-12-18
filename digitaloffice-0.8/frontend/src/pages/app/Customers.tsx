// DIGITALOFFICE_STAGE4_LIST_RENDERING_V1
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ImportDialog, type ImportColumn } from '../../components/ImportDialog';
import { Pager, usePaged } from '../../components/Pager';
import { useToast } from '../../components/Toast';
import { Alert, Button, Card, EmptyState, Field, inputCls, PageHeader, SkeletonRows, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { STATES, stateName } from '../../lib/states';
import { Link } from 'react-router-dom';
import { inr } from '../../lib/format';
import type { Customer, CustomerBalance } from '../../lib/types';

type Form = Omit<Customer, 'id'>;
const empty: Form = { name: '', gstin: '', phone: '', email: '', billingAddress: '', stateCode: '' };

const CUSTOMER_IMPORT_COLUMNS: ImportColumn[] = [
  { key: 'name', label: 'Name', aliases: ['customer', 'customername', 'party', 'partyname', 'company'], required: true, example: 'Sharma Electronics' },
  { key: 'gstin', label: 'GSTIN', aliases: ['gst', 'gstno', 'gstnumber'], example: '27ABCDE1234F1Z5' },
  { key: 'stateCode', label: 'State code', aliases: ['state', 'statecode', 'pos', 'placeofsupply'], example: '27' },
  { key: 'phone', label: 'Phone', aliases: ['mobile', 'contact', 'phoneno', 'mobileno'], example: '9820000000' },
  { key: 'email', label: 'Email', aliases: ['emailid', 'mail'], example: 'accounts@sharma.example' },
  { key: 'billingAddress', label: 'Address', aliases: ['billingaddress', 'addr', 'fulladdress'], example: '21 Linking Road, Mumbai 400050' },
];

export default function Customers() {
  const { business, isManager } = useBusiness();
  const biz = useBizPath();
  const [list, setList] = useState<Customer[]>([]);
  const [form, setForm] = useState<Form>(empty);
  const [editId, setEditId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [importing, setImporting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const toast = useToast();

  const [balances, setBalances] = useState<Map<number, CustomerBalance>>(new Map());

  const load = () => {
    api<CustomerBalance[]>(biz('/customers/balances'))
      .then((b) => setBalances(new Map(b.map((x) => [x.customerId, x]))))
      .catch(() => undefined);
    return fetchAllPages<Customer>(biz('/customers/page')).then(setList).catch((e) => setError(errorMessage(e))).finally(() => setLoaded(true));
  };
  useEffect(() => {
    if (business) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (editId) await api(biz(`/customers/${editId}`), { method: 'PUT', body: form });
      else await api(biz('/customers'), { method: 'POST', body: form });
      toast.success(editId ? `${form.name} updated` : `${form.name} added`);
      setForm(empty);
      setEditId(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const edit = (c: Customer) => {
    setEditId(c.id);
    setForm({
      name: c.name, gstin: c.gstin ?? '', phone: c.phone ?? '', email: c.email ?? '',
      billingAddress: c.billingAddress ?? '', stateCode: c.stateCode ?? '',
    });
  };

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return list;
    return list.filter((c) => `${c.name} ${c.gstin ?? ''} ${c.phone ?? ''}`.toLowerCase().includes(query));
  }, [list, q]);
  const paged = usePaged(filtered, 25);

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Customer master used for invoices and quotations."
        actions={
          <>
            {isManager && <Button variant="secondary" onClick={() => setImporting(true)}>Import Excel</Button>}
            <Button variant="secondary" disabled={!list.length} onClick={() => exportSheets('customers', [{
              name: 'Customers',
              rows: list.map((c) => ({ Name: c.name, GSTIN: c.gstin ?? '', 'State code': c.stateCode ?? '', State: stateName(c.stateCode),
                Phone: c.phone ?? '', Email: c.email ?? '', Address: c.billingAddress ?? '' })),
            }])}>Export Excel</Button>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      {importing && (
        <ImportDialog
          title="Import customers"
          columns={CUSTOMER_IMPORT_COLUMNS}
          endpoint={biz('/customers/import')}
          templateName="customers-import-template"
          onClose={() => setImporting(false)}
          onDone={load}
        />
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="lg:col-span-1">
          <Card title={editId ? 'Edit customer' : 'Add customer'}>
            <div className="space-y-3">
              <Field label="Name *"><input className={inputCls} value={form.name} onChange={set('name')} required /></Field>
              <Field label="GSTIN">
                <input
                  className={inputCls}
                  value={form.gstin}
                  maxLength={15}
                  onChange={(e) => {
                    const g = e.target.value.toUpperCase();
                    setForm((f) => ({ ...f, gstin: g, stateCode: /^\d{2}/.test(g) ? g.slice(0, 2) : f.stateCode }));
                  }}
                />
              </Field>
              <Field label="State (place of supply)">
                <select className={inputCls} value={form.stateCode} onChange={set('stateCode')}>
                  <option value="">Same as business</option>
                  {STATES.map((s) => <option key={s.code} value={s.code}>{s.code} - {s.name}</option>)}
                </select>
              </Field>
              <Field label="Phone"><input className={inputCls} value={form.phone} onChange={set('phone')} /></Field>
              <Field label="Email"><input className={inputCls} type="email" value={form.email} onChange={set('email')} /></Field>
              <Field label="Billing address"><textarea className={inputCls} rows={3} value={form.billingAddress} onChange={set('billingAddress')} /></Field>
              <div className="flex justify-end gap-2">
                {editId && <Button variant="secondary" onClick={() => { setEditId(null); setForm(empty); }}>Cancel</Button>}
                <Button type="submit">{editId ? 'Save' : 'Add customer'}</Button>
              </div>
            </div>
          </Card>
        </form>
        <Card className="lg:col-span-2" title={`${list.length} customers`} actions={
          <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        }>
          <div className="-m-5 touch-pan-x overscroll-x-contain overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead className="sticky top-0 bg-white"><tr><Th>Name</Th><Th>GSTIN</Th><Th>State</Th><Th>Phone</Th><Th right>Balance</Th><Th /></tr></thead>
              <tbody>
                {!loaded && <SkeletonRows cols={6} />}
                {paged.slice.map((c) => {
                  const b = balances.get(c.id);
                  const bal = Number(b?.balance ?? 0);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <Td className="font-medium">
                        <Link to={`/app/customers/${c.id}/ledger`} className="hover:text-indigo-700 hover:underline">{c.name}</Link>
                      </Td>
                      <Td>{c.gstin}</Td>
                      <Td>{stateName(c.stateCode)}</Td>
                      <Td>{c.phone}</Td>
                      <Td right className={bal > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}>
                        {bal ? inr(bal) : '-'}
                        {b && b.openInvoices > 0 && <div className="text-[11px] font-normal text-slate-400">{b.openInvoices} open</div>}
                      </Td>
                      <Td right className="whitespace-nowrap">
                        <Link to={`/app/customers/${c.id}/ledger`} className="mr-3 text-xs font-medium text-indigo-600 hover:underline" aria-label={`Statement for ${c.name}`}>Statement</Link>
                        <button type="button" className="text-xs font-medium text-indigo-600 hover:underline" aria-label={`Edit ${c.name}`} onClick={() => edit(c)}>Edit</button>
                      </Td>
                    </tr>
                  );
                })}
                {loaded && filtered.length === 0 && (
                  <tr><td colSpan={6}>
                    {list.length === 0
                      ? <EmptyState icon="users" title="No customers yet" text="Add a customer with the form, or import your customer list from Excel." />
                      : <p className="px-3 py-6 text-center text-sm text-slate-400">No customers match "{q}".</p>}
                  </td></tr>
                )}
              </tbody>
            </table>
            <Pager {...paged} />
          </div>
        </Card>
      </div>
    </>
  );
}
