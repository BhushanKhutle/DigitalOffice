import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Field, inputCls, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr } from '../../lib/format';
import type { Employee } from '../../lib/types';

interface Form {
  employeeCode: string; name: string; phone: string; email: string; designation: string;
  joiningDate: string; monthlySalary: string; active: boolean;
}
const empty: Form = { employeeCode: '', name: '', phone: '', email: '', designation: '', joiningDate: '', monthlySalary: '', active: true };

export default function Employees() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [list, setList] = useState<Employee[] | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [editId, setEditId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const load = () => fetchAllPages<Employee>(biz('/employees/page')).then(setList).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    if (business) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const body = { ...form, monthlySalary: Number(form.monthlySalary || 0), joiningDate: form.joiningDate || null };
    try {
      if (editId) await api(biz(`/employees/${editId}`), { method: 'PUT', body });
      else await api(biz('/employees'), { method: 'POST', body });
      setMsg(editId ? 'Employee updated.' : 'Employee added.');
      setForm(empty);
      setEditId(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const edit = (x: Employee) => {
    setEditId(x.id);
    setForm({
      employeeCode: x.employeeCode ?? '', name: x.name, phone: x.phone ?? '', email: x.email ?? '',
      designation: x.designation ?? '', joiningDate: x.joiningDate ?? '', monthlySalary: String(x.monthlySalary), active: x.active,
    });
  };

  const shown = (list ?? []).filter((x) => showInactive || x.active);
  const payroll = (list ?? []).filter((x) => x.active).reduce((a, x) => a + Number(x.monthlySalary), 0);

  return (
    <>
      <PageHeader
        title="Employees"
        subtitle={`Employee master for attendance and salary. Active monthly payroll: ${inr(payroll)}`}
        actions={<Button variant="secondary" disabled={!list?.length} onClick={() => exportSheets('employees', [{
          name: 'Employees',
          rows: (list ?? []).map((x) => ({ Code: x.employeeCode ?? '', Name: x.name, Designation: x.designation ?? '', Phone: x.phone ?? '',
            Email: x.email ?? '', 'Joining date': x.joiningDate ?? '', 'Monthly salary': Number(x.monthlySalary), Active: x.active ? 'Yes' : 'No' })),
        }])}>Export Excel</Button>}
      />
      {error && <Alert>{error}</Alert>}
      {msg && <Alert kind="success">{msg}</Alert>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={submit}>
          <Card title={editId ? 'Edit employee' : 'Add employee'}>
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Code"><input className={inputCls} value={form.employeeCode} onChange={set('employeeCode')} maxLength={30} /></Field>
                <div className="col-span-2"><Field label="Name *"><input className={inputCls} value={form.name} onChange={set('name')} required /></Field></div>
              </div>
              <Field label="Designation"><input className={inputCls} value={form.designation} onChange={set('designation')} /></Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Phone"><input className={inputCls} value={form.phone} onChange={set('phone')} /></Field>
                <Field label="Email"><input className={inputCls} type="email" value={form.email} onChange={set('email')} /></Field>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Joining date"><input className={inputCls} type="date" value={form.joiningDate} onChange={set('joiningDate')} /></Field>
                <Field label="Monthly salary *"><input className={inputCls} type="number" min="0" step="0.01" value={form.monthlySalary} onChange={set('monthlySalary')} required /></Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} /> Active
              </label>
              <div className="flex justify-end gap-2">
                {editId && <Button variant="secondary" onClick={() => { setEditId(null); setForm(empty); }}>Cancel</Button>}
                <Button type="submit">{editId ? 'Save' : 'Add employee'}</Button>
              </div>
            </div>
          </Card>
        </form>
        <Card className="lg:col-span-2" title={`${shown.length} employees`} actions={
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
        }>
          {list === null ? <Spinner /> : (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full">
                <thead><tr><Th>Code</Th><Th>Name</Th><Th>Designation</Th><Th>Joined</Th><Th right>Salary</Th><Th /></tr></thead>
                <tbody>
                  {shown.map((x) => (
                    <tr key={x.id} className="hover:bg-slate-50">
                      <Td>{x.employeeCode}</Td>
                      <Td className="font-medium">{x.name} {!x.active && <Badge>Inactive</Badge>}</Td>
                      <Td>{x.designation}</Td>
                      <Td>{displayDate(x.joiningDate)}</Td>
                      <Td right>{inr(x.monthlySalary)}</Td>
                      <Td right><button className="text-xs text-indigo-600 hover:underline" onClick={() => edit(x)}>Edit</button></Td>
                    </tr>
                  ))}
                  {shown.length === 0 && <tr><Td className="text-slate-400">No employees yet.</Td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
