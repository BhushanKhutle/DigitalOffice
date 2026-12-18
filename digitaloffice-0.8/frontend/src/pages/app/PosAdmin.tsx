import { useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Field, PageHeader, Spinner, inputCls } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness, type Role } from '../../lib/business';
import { docSettingsOf, type DocSettings } from '../../lib/docSettings';
import type { Business } from '../../lib/types';

interface Member { id: number; userId: number; name?: string; email?: string; role: Role }
interface Terminal { id: number; code: string; name: string; active: boolean }
interface Permission { code: string; label: string }
interface Cashier { userId: number; name?: string; email?: string; active: boolean }

export default function PosAdmin() {
  const { business, role, refresh: loadBusinessRefresh } = useBusiness();
  const biz = useBizPath();
  const isOwner = role === 'OWNER';
  const canManage = isOwner || role === 'ADMIN';
  const [members, setMembers] = useState<Member[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [catalog, setCatalog] = useState<Permission[]>([]);
  const [memberId, setMemberId] = useState('');
  const [terminalId, setTerminalId] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [cashiers, setCashiers] = useState<Cashier[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [printFormat, setPrintFormat] = useState<'A4' | 'THERMAL'>(() => docSettingsOf(business).printFormat);
  // POS_COUNTER_ADMIN_PATCH_V1: counter form state.
  const [showCounterForm, setShowCounterForm] = useState(false);
  const [editingTerminalId, setEditingTerminalId] = useState<number | null>(null);
  const [counterCode, setCounterCode] = useState('');
  const [counterName, setCounterName] = useState('');
  const activeTerminals = useMemo(() => terminals.filter(t => t.active), [terminals]);
  const staff = useMemo(() => members.filter(m => m.role === 'STAFF'), [members]);
  const selectedMember = staff.find(m => String(m.id) === memberId);

  const loadBase = async () => {
    setLoading(true); setError('');
    try {
      const [team, counters] = await Promise.all([
        api<{ members: Member[] }>(biz('/members')),
        api<Terminal[]>(biz('/pos/terminals')),
      ]);
      setMembers(team.members);
      // POS_COUNTER_ADMIN_PATCH_V1: retain inactive counters for administration.
      setTerminals(counters);
      setMemberId(cur => cur && team.members.some(m => String(m.id) === cur && m.role === 'STAFF')
        ? cur : String(team.members.find(m => m.role === 'STAFF')?.id ?? ''));
      setTerminalId(cur => cur && counters.some(t => String(t.id) === cur && t.active)
        ? cur : String(counters.find(t => t.active)?.id ?? ''));
      if (isOwner) {
        const c = await api<{ permissions: Permission[] }>(biz('/members/permissions/catalog'));
        setCatalog(c.permissions);
      }
    } catch (e) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    setPrintFormat(docSettingsOf(business).printFormat);
  }, [business?.id, business?.documentSettings]);

  useEffect(() => {
    if (business && canManage) void loadBase();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, role]);

  useEffect(() => {
    if (!isOwner || !memberId) { setPermissions([]); return; }
    let alive = true;
    api<{ permissions: string[] }>(biz(`/members/${memberId}/permissions`))
      .then(r => { if (alive) setPermissions(r.permissions); })
      .catch(e => { if (alive) setError(errorMessage(e)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId, business?.id, isOwner]);

  const refreshCashiers = async () => {
    if (!terminalId) { setCashiers([]); return; }
    try {
      const r = await api<{ cashiers: Cashier[] }>(biz(`/members/pos/counter-cashiers?terminalId=${terminalId}`));
      setCashiers(r.cashiers);
    } catch (e) { setError(errorMessage(e)); }
  };
  useEffect(() => { void refreshCashiers(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, [terminalId, business?.id]);

  // POS_COUNTER_ADMIN_PATCH_V1: use existing PosController terminal APIs.
  const resetCounterForm = () => {
    setShowCounterForm(false);
    setEditingTerminalId(null);
    setCounterCode('');
    setCounterName('');
  };

  const startEditCounter = (terminal: Terminal) => {
    setEditingTerminalId(terminal.id);
    setCounterCode(terminal.code);
    setCounterName(terminal.name);
    setShowCounterForm(true);
  };

  const saveCounter = async () => {
    const code = counterCode.trim().toUpperCase();
    const name = counterName.trim();
    if (!/^[A-Z0-9_-]{2,40}$/.test(code)) {
      setError('Counter code must be 2-40 characters using letters, numbers, _ or -.');
      return;
    }
    if (!name || name.length > 100) {
      setError('Enter a counter name (maximum 100 characters).');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      if (editingTerminalId !== null) {
        await api(biz(`/pos/terminals/${editingTerminalId}`), {
          method: 'PUT', body: { code, name, active: true },
        });
        setNotice(`Counter "${name}" updated and activated.`);
      } else {
        const created = await api<Terminal>(biz('/pos/terminals'), {
          method: 'POST', body: { code, name, active: true },
        });
        setNotice(`Counter "${created.name}" created successfully.`);
        setTerminalId(String(created.id));
      }
      resetCounterForm();
      await loadBase();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const setCounterActive = async (terminal: Terminal, active: boolean) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await api(biz(`/pos/terminals/${terminal.id}`), {
        method: 'PUT', body: { code: terminal.code, name: terminal.name, active },
      });
      if (!active && terminalId === String(terminal.id)) {
        setTerminalId(String(activeTerminals.find(t => t.id !== terminal.id)?.id ?? ''));
      }
      setNotice(active ? `Counter "${terminal.name}" activated.` : `Counter "${terminal.name}" deactivated.`);
      await loadBase();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const savePrintFormat = async () => {
    if (!business || !canManage) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const settings: DocSettings = { ...docSettingsOf(business), printFormat };
      await api<Business>(`/businesses/${business.id}/document-settings`, {
        method: 'PUT',
        body: { logoDataUrl: business.logoDataUrl || null, settings: JSON.stringify(settings) },
      });
      await refreshBusiness();
      setNotice(`Default printer format saved: ${printFormat === 'A4' ? 'A4 full-page' : 'Thermal receipt'}.`);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const refreshBusiness = async () => {
    // POS administration and Business Profile use the same persisted business document settings.
    await loadBusinessRefresh();
  };

  const savePermissions = async () => {
    if (!memberId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api(biz(`/members/${memberId}/permissions`), { method: 'PUT', body: { permissions } });
      setNotice(`Module permissions saved for ${selectedMember?.name || selectedMember?.email || 'staff member'}.`);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const setCashierActive = async (userId: number, active: boolean) => {
    if (!terminalId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api(biz(`/members/pos/counter-cashiers?terminalId=${terminalId}`), {
        method: 'PUT', body: { userId, active },
      });
      await refreshCashiers();
      setNotice(active ? 'Cashier assigned to this counter.' : 'Cashier assignment disabled.');
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  if (!canManage) return <Alert>You need an owner or admin role to manage POS counters.</Alert>;
  if (loading) return <Spinner label="Loading POS administration..." />;

  return <div className="space-y-5">
    <PageHeader title="POS administration" subtitle="Manage module access and assign cashiers to counters." />
    {error && <Alert>{error}</Alert>}
    {notice && <Alert kind="success">{notice}</Alert>}
    {/* POS_COUNTER_ADMIN_PATCH_V1: create, edit and activate/deactivate counters. */}
    <Card title="POS counters">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Create billing counters and control which counters are available to cashiers.</p>
        <Button onClick={() => {
          if (showCounterForm && editingTerminalId === null) setShowCounterForm(false);
          else { setEditingTerminalId(null); setCounterCode(''); setCounterName(''); setShowCounterForm(true); }
        }} disabled={busy}>
          {showCounterForm && editingTerminalId === null ? 'Close form' : 'Add POS counter'}
        </Button>
      </div>
      {showCounterForm && <div className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Counter code">
          <input className={inputCls} value={counterCode} maxLength={40} placeholder="e.g. COUNTER02"
            onChange={e => setCounterCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            disabled={editingTerminalId !== null} />
        </Field>
        <Field label="Counter name">
          <input className={inputCls} value={counterName} maxLength={100} placeholder="e.g. Billing Counter 2"
            onChange={e => setCounterName(e.target.value)} />
        </Field>
        <div className="flex gap-2">
          <Button onClick={() => void saveCounter()} loading={busy}>
            {editingTerminalId === null ? 'Create counter' : 'Save changes'}
          </Button>
          <Button variant="secondary" onClick={resetCounterForm} disabled={busy}>Cancel</Button>
        </div>
        <p className="text-xs text-slate-500 sm:col-span-3">Code must be unique and 2-40 characters. Counter codes cannot be changed after creation.</p>
      </div>}
      <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {terminals.map(t => <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{t.name}</span>
              <Badge tone={t.active ? 'green' : 'slate'}>{t.active ? 'Active' : 'Inactive'}</Badge>
            </div>
            <div className="text-xs text-slate-500">Code: {t.code} · Counter ID: {t.id}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => startEditCounter(t)}>Edit</Button>
            <Button variant={t.active ? 'danger' : 'primary'} disabled={busy}
              onClick={() => void setCounterActive(t, !t.active)}>
              {t.active ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        </div>)}
        {!terminals.length && <p className="p-4 text-sm text-slate-500">No POS counters created yet. Add your first billing counter above.</p>}
      </div>
    </Card>

    <Card title="Counter cashier assignments">
      {activeTerminals.length === 0 ? <p className="text-sm text-slate-500">No active POS counters. Create one from POS Terminal first.</p> : <div className="space-y-4">
        <Field label="POS counter"><select className={inputCls} value={terminalId} onChange={e => setTerminalId(e.target.value)}>
          {activeTerminals.map(t => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
        </select></Field>
        {staff.length === 0 ? <p className="text-sm text-slate-500">Add a STAFF member in Team first.</p> : <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {staff.map(m => {
            const assigned = cashiers.some(c => c.userId === m.userId && c.active);
            return <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div><div className="font-medium">{m.name || m.email || `User ${m.userId}`}</div><div className="text-xs text-slate-500">{m.email || 'Staff member'}</div></div>
              <div className="flex items-center gap-3"><Badge tone={assigned ? 'green' : 'slate'}>{assigned ? 'Assigned' : 'Not assigned'}</Badge>
                <Button variant={assigned ? 'secondary' : 'primary'} disabled={busy || !terminalId}
                  onClick={() => void setCashierActive(m.userId, !assigned)}>{assigned ? 'Unassign' : 'Assign'}</Button>
              </div>
            </div>;
          })}
        </div>}
        <p className="text-xs text-slate-500">Only assigned staff can access shifts at this counter. Owners and admins retain manager access.</p>
      </div>}
    </Card>
    <Card title="Printer type">
      <p className="mb-3 text-sm text-slate-600">
        This is the shared default for POS-generated bills and regular invoices. Changing it here also updates Business Profile print management.
      </p>
      <Field label="Default print format">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setPrintFormat('A4')}
            className={`rounded-lg border p-3 text-left ${printFormat === 'A4' ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 bg-white'}`}>
            <span className="block text-sm font-semibold">A4</span>
            <span className="mt-1 block text-xs text-slate-500">Full-page invoice</span>
          </button>
          <button type="button" onClick={() => setPrintFormat('THERMAL')}
            className={`rounded-lg border p-3 text-left ${printFormat === 'THERMAL' ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 bg-white'}`}>
            <span className="block text-sm font-semibold">Thermal</span>
            <span className="mt-1 block text-xs text-slate-500">80 mm receipt</span>
          </button>
        </div>
      </Field>
      <div className="mt-3 flex justify-end">
        <Button onClick={() => void savePrintFormat()} loading={busy} disabled={!canManage}>Save printer setting</Button>
      </div>
    </Card>

    {isOwner && <Card title="Staff module permissions">
      <p className="mb-3 text-sm text-slate-600">Choose which modules each STAFF member can access. Owners and admins retain full access.</p>
      {staff.length === 0 ? <p className="text-sm text-slate-500">No STAFF members available.</p> : <>
        <Field label="Staff member"><select className={inputCls} value={memberId} onChange={e => setMemberId(e.target.value)}>
          {staff.map(m => <option key={m.id} value={m.id}>{m.name || m.email || `User ${m.userId}`}</option>)}
        </select></Field>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {catalog.map(p => <label key={p.code} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
            <input type="checkbox" checked={permissions.includes(p.code)}
              onChange={e => setPermissions(current => e.target.checked ? [...current, p.code] : current.filter(code => code !== p.code))} />
            <span>{p.label}</span>
          </label>)}
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => void savePermissions()} loading={busy} disabled={!memberId}>Save permissions</Button></div>
        <p className="mt-2 text-xs text-slate-500">Permissions use the existing backend authorization checks.</p>
      </>}
    </Card>}
  </div>;
}
