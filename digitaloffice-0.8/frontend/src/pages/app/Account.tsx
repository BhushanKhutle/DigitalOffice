import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { GoogleButton } from '../../components/GoogleButton';
import { PasswordField, passwordProblems } from '../../components/PasswordField';
import { useToast } from '../../components/Toast';
import { Alert, Badge, Button, Card, PageHeader, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useAuth, type AuthConfig, type AuthResponse } from '../../lib/auth';
import { displayDate } from '../../lib/format';
import type { User } from '../../lib/types';

interface AccountInfo {
  user: User;
  passwordChangedAt?: string;
  managed: boolean;
  emailSending: boolean;
}

/** My account: sign-in methods, email verification, change / set password. */
export default function Account() {
  const { user, applySession, setUser } = useAuth();
  const toast = useToast();
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState<'' | 'pw' | 'resend'>('');

  const load = () => api<AccountInfo>('/auth/account').then((a) => { setInfo(a); setUser(a.user); }).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    load();
    api<AuthConfig>('/auth/config').then(setConfig).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onGoogle = useCallback(async (credential: string) => {
    setError('');
    try {
      setUser(await api<User>('/auth/link-google', { method: 'POST', body: { credential } }));
      toast.success('Google linked. Your email is verified.');
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setUser, toast]);

  if (!info || !user) return error ? <Alert>{error}</Alert> : <Spinner />;
  const u = info.user;
  const mismatch = confirm.length > 0 && confirm !== next;
  const idForRules = u.loginId ?? u.email;

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch) return;
    setBusy('pw');
    setError('');
    try {
      const r = u.hasPassword
        ? await api<AuthResponse>('/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } })
        : await api<AuthResponse>('/auth/set-password', { method: 'POST', body: { newPassword: next } });
      applySession(r);
      setCurrent(''); setNext(''); setConfirm('');
      toast.success(u.hasPassword ? 'Password changed. Other sessions were signed out.' : 'Password sign-in added.');
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const resend = async () => {
    setBusy('resend');
    setError('');
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      toast.success(`Verification email sent to ${u.email}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageHeader title="My account" subtitle="How you sign in, and your password." />
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
        <Card title="Profile & sign-in methods">
          <dl className="space-y-3 text-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4"><dt className="text-slate-500">Name</dt><dd className="text-right font-medium">{u.displayName}</dd></div>
            {u.loginId && <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4"><dt className="text-slate-500">User ID</dt><dd className="text-right font-mono">{u.loginId}</dd></div>}
            {u.email && (
              <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="text-slate-500">Email</dt>
                <dd className="flex flex-wrap items-center justify-end gap-2 text-right">
                  {u.email} {u.emailVerified ? <Badge tone="green" dot>Verified</Badge> : <Badge tone="amber" dot>Not verified</Badge>}
                </dd>
              </div>
            )}
            <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-slate-500">Password sign-in</dt>
              <dd>{u.hasPassword ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</dd>
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-slate-500">Google sign-in</dt>
              <dd>{u.hasGoogle ? <Badge tone="green">Linked</Badge> : <Badge>Not linked</Badge>}</dd>
            </div>
            {info.passwordChangedAt && (
              <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4"><dt className="text-slate-500">Password last changed</dt><dd>{displayDate(String(info.passwordChangedAt).slice(0, 10))}</dd></div>
            )}
          </dl>
          {info.managed && (
            <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
              This account was created by your business owner. If you forget the password, ask them to reset it on the Team page.
            </p>
          )}
        </Card>

        {u.email && !u.emailVerified && (
          <Card title="Verify your email">
            <p className="text-sm text-slate-600">Verifying proves that <b>{u.email}</b> is yours. Then you can join businesses that invite you, and reset a forgotten password by email.</p>
            <div className="mt-4 space-y-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Option 1 - email link</div>
                <Button variant="secondary" className="mt-2" loading={busy === 'resend'} onClick={resend}>Send verification email</Button>
                {!info.emailSending && (
                  <p className="mt-1 text-xs text-slate-400">Email is not set up on this server yet{config?.devLoginEnabled ? ' (dev: the link is written to the backend log)' : ''}.</p>
                )}
              </div>
              {config?.googleEnabled && config.googleClientId && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Option 2 - Google</div>
                  <p className="mb-2 mt-1 text-xs text-slate-500">Sign in with the Google account for {u.email}. This also lets you use "Continue with Google" later.</p>
                  <GoogleButton clientId={config.googleClientId} onCredential={onGoogle} onError={setError} />
                </div>
              )}
            </div>
          </Card>
        )}

        {u.emailVerified && !u.hasGoogle && config?.googleEnabled && config.googleClientId && (
          <Card title="Add Google sign-in">
            <p className="mb-3 text-sm text-slate-600">Use the Google account for {u.email}.</p>
            <GoogleButton clientId={config.googleClientId} onCredential={onGoogle} onError={setError} />
          </Card>
        )}

        <Card title={u.hasPassword ? 'Change password' : 'Add password sign-in'}>
          {!u.hasPassword && !u.emailVerified ? (
            <p className="text-sm text-slate-500">Verify your email first. Your email will be your user ID.</p>
          ) : (
            <form onSubmit={savePassword} className="space-y-4">
              {!u.hasPassword && <p className="text-sm text-slate-500">Your user ID will be <b>{u.email}</b>.</p>}
              {u.hasPassword && <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />}
              <PasswordField label="New password" value={next} onChange={setNext} autoComplete="new-password" loginId={idForRules} showRules />
              <div>
                <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
                {mismatch && <p className="mt-1 text-xs text-rose-600">The passwords do not match.</p>}
              </div>
              <Button type="submit" loading={busy === 'pw'} disabled={mismatch || passwordProblems(next, idForRules).length > 0}>
                {u.hasPassword ? 'Change password' : 'Add password'}
              </Button>
              {u.hasPassword && <p className="text-xs text-slate-400">Changing your password signs you out on all other devices.</p>}
            </form>
          )}
        </Card>
      </div>
    </>
  );
}
