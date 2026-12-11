import { useEffect, useState, type FormEvent } from 'react';
import { useDialogs } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import { Alert, Badge, Button, Card, Field, inputCls, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useBizPath, useBusiness, type Role } from '../../lib/business';
import { displayDate } from '../../lib/format';

interface Member { id: number; userId: number; name?: string; email?: string; role: Role; since: string }
interface Invite { id: number; email: string; role: Role; createdAt: string }

const ROLE_HELP: Record<Role, string> = {
  OWNER: 'Everything, including roles and removing members.',
  ADMIN: 'Everything except changing roles or removing an owner.',
  STAFF: 'Invoices, quotations, stock, attendance and cash-book entries. Cannot cancel documents, delete entries, see salaries or manage the team. '
    + 'Purchases, cost prices, supplier balances and financial reports only if the owner allows it below.',
};
const tone = (r: Role) => (r === 'OWNER' ? 'indigo' : r === 'ADMIN' ? 'green' : 'slate');

export default function Team() {
  const { user } = useAuth();
  const { business, role, staffCanViewFinancials, refreshRole } = useBusiness();
  const biz = useBizPath();
  const [data, setData] = useState<{ members: Member[]; invites: Invite[] } | null>(null);
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<Role>('STAFF');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState(''); // invite result: stays on the page (it explains what happens next)
  const toast = useToast();
  const dialogs = useDialogs();

  const load = () => api<{ members: Member[]; invites: Invite[] }>(biz('/members')).then(setData).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    if (business) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await fn();
      toast.success(ok);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      const r = await api<{ status: 'ADDED' | 'INVITED'; email: string }>(biz('/members/invite'), { method: 'POST', body: { email, role: newRole } });
      setMsg(r.status === 'ADDED'
        ? `${r.email} already had an account and has been added.`
        : `Invite saved. ${r.email} will join automatically the next time they sign in with that email.`);
      setEmail('');
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const isOwner = role === 'OWNER';
  const canManage = role === 'OWNER' || role === 'ADMIN';

  return (
    <>
      <PageHeader title="Team" subtitle={`Who can access ${business?.name ?? 'this business'} and what they can do.`} />
      {error && <Alert>{error}</Alert>}
      {msg && <Alert kind="success">{msg}</Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          {canManage && (
            <form onSubmit={invite}>
              <Card title="Invite a team member">
                <div className="space-y-3">
                  <Field label="Email" hint="The Google account email they will sign in with">
                    <input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                  </Field>
                  <Field label="Role">
                    <select className={inputCls} value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
                      <option value="STAFF">Staff</option>
                      <option value="ADMIN">Admin</option>
                      {isOwner && <option value="OWNER">Owner</option>}
                    </select>
                  </Field>
                  <p className="text-xs text-slate-500">{ROLE_HELP[newRole]}</p>
                  <Button type="submit" className="w-full">Send invite</Button>
                </div>
              </Card>
            </form>
          )}
          {isOwner && (
            <Card title="Staff access to financials">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={staffCanViewFinancials}
                  onChange={(e) => {
                    const allowed = e.target.checked;
                    run(() => api(biz('/members/staff-financials'), { method: 'PUT', body: { allowed } }),
                      allowed ? 'Staff can now see financial reports, purchases and cost prices.' : 'Financial data is now hidden from staff.')
                      .then(refreshRole);
                  }} />
                <span>
                  Staff can see financial reports, purchases, cost prices, profit and supplier balances.
                  <span className="block text-xs text-slate-500">Off by default. Owners and admins always have access.</span>
                </span>
              </label>
            </Card>
          )}
          <Card title="Roles">
            <dl className="space-y-3 text-sm">
              {(Object.keys(ROLE_HELP) as Role[]).map((r) => (
                <div key={r}><dt><Badge tone={tone(r)}>{r}</Badge></dt><dd className="mt-1 text-slate-600">{ROLE_HELP[r]}</dd></div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Members">
            {!data ? <Spinner /> : (
              <div className="-m-5 overflow-x-auto">
                <table className="w-full">
                  <thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Since</Th><Th /></tr></thead>
                  <tbody>
                    {data.members.map((m) => {
                      const self = m.userId === user?.id;
                      return (
                        <tr key={m.id}>
                          <Td className="font-medium">{m.name}{self && <span className="ml-1 text-xs text-slate-400">(you)</span>}</Td>
                          <Td>{m.email}</Td>
                          <Td>
                            {isOwner && !self ? (
                              <select className="rounded border border-slate-300 px-1 py-0.5 text-xs" value={m.role}
                                onChange={(e) => run(() => api(biz(`/members/${m.id}`), { method: 'PUT', body: { role: e.target.value } }), 'Role updated.')}>
                                <option value="OWNER">OWNER</option><option value="ADMIN">ADMIN</option><option value="STAFF">STAFF</option>
                              </select>
                            ) : <Badge tone={tone(m.role)}>{m.role}</Badge>}
                          </Td>
                          <Td>{displayDate(String(m.since).slice(0, 10))}</Td>
                          <Td right>
                            {canManage && !self && (isOwner || m.role !== 'OWNER') && (
                              <button className="text-xs text-rose-600 hover:underline"
                                onClick={async () => {
                                  if (await dialogs.confirm({ title: `Remove ${m.name || m.email}?`, message: `${m.email} will lose access to ${business?.name ?? 'this business'} immediately.`,
                                    confirmLabel: 'Remove member', danger: true })) {
                                    run(() => api(biz(`/members/${m.id}`), { method: 'DELETE' }), 'Member removed.');
                                  }
                                }}>
                                Remove
                              </button>
                            )}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Pending invites">
            {!data ? <Spinner /> : data.invites.length === 0 ? <p className="text-sm text-slate-500">No pending invites.</p> : (
              <div className="-m-5 overflow-x-auto">
                <table className="w-full">
                  <thead><tr><Th>Email</Th><Th>Role</Th><Th>Invited</Th><Th /></tr></thead>
                  <tbody>
                    {data.invites.map((i) => (
                      <tr key={i.id}>
                        <Td>{i.email}</Td>
                        <Td><Badge tone={tone(i.role)}>{i.role}</Badge></Td>
                        <Td>{displayDate(String(i.createdAt).slice(0, 10))}</Td>
                        <Td right>
                          {canManage && (
                            <button className="text-xs text-rose-600 hover:underline"
                              onClick={() => run(() => api(biz(`/members/invites/${i.id}`), { method: 'DELETE' }), 'Invite revoked.')}>
                              Revoke
                            </button>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
