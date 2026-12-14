import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { PasswordField, passwordProblems } from '../components/PasswordField';
import { Alert, Button, Field, inputCls, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth, type AuthResponse } from '../lib/auth';

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/** /verify-email?token=... (link from the verification email). Works signed in or not. */
export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const started = useRef(false); // React StrictMode runs effects twice in dev; a link works only once

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState({ ok: false, text: 'This link is incomplete. Open the link from the email again.' });
      return;
    }
    api<{ email: string; joinedBusinesses: number }>('/auth/verify-email', { method: 'POST', body: { token } })
      .then((r) => {
        setState({ ok: true, text: `Thank you. ${r.email} is verified.${r.joinedBusinesses ? ` You joined ${r.joinedBusinesses} business(es) you were invited to.` : ''}` });
        refreshUser().catch(() => undefined);
      })
      .catch((e) => setState({ ok: false, text: errorMessage(e) }));
  }, [token, refreshUser]);

  return (
    <Box title="Verify your email">
      {!state ? <Spinner label="Checking the link..." /> : <Alert kind={state.ok ? 'success' : 'error'}>{state.text}</Alert>}
      {state && (
        <Link to={user ? '/app' : '/login'}><Button className="w-full">{user ? 'Go to DigitalOffice' : 'Sign in'}</Button></Link>
      )}
    </Box>
  );
}

/** /forgot-password: always shows the same message (does not reveal whether the email has an account). */
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box title="Forgot your password?">
      {sent ? (
        <>
          <Alert kind="success">
            If an account exists for {email}, we have sent a link to reset the password. It is valid for 1 hour. Check the spam folder too.
          </Alert>
          <p className="text-sm text-slate-600">
            Staff accounts created by your employer: ask the business owner to reset your password on the Team page.
          </p>
          <Link to="/login" className="mt-4 block text-center text-sm font-medium text-indigo-600 hover:underline">Back to sign in</Link>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <p className="text-sm text-slate-500">Enter the email you signed up with. We will send you a link to choose a new password.</p>
          <Field label="Email">
            <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
          </Field>
          <Button type="submit" className="w-full" loading={busy}>Send reset link</Button>
          <Link to="/login" className="block text-center text-sm text-indigo-600 hover:underline">Back to sign in</Link>
        </form>
      )}
    </Box>
  );
}

/** /reset-password?token=... (link from the reset email). */
export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch) return;
    setBusy(true);
    setError('');
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box title="Choose a new password">
      {done ? (
        <>
          <Alert kind="success">Your password has been changed. You have been signed out everywhere else.</Alert>
          <Link to="/login"><Button className="w-full">Sign in</Button></Link>
        </>
      ) : !token ? (
        <Alert>This link is incomplete. Open the link from the email again, or request a new one.</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" showRules />
          <div>
            <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            {mismatch && <p className="mt-1 text-xs text-rose-600">The passwords do not match.</p>}
          </div>
          <Button type="submit" className="w-full" loading={busy} disabled={mismatch || passwordProblems(password).length > 0}>Save new password</Button>
          {error && <Link to="/forgot-password" className="block text-center text-sm text-indigo-600 hover:underline">Request a new link</Link>}
        </form>
      )}
    </Box>
  );
}

/**
 * Full-page "change your temporary password" step. Shown by RequireAuth whenever the session is marked
 * mustChangePassword (the API rejects everything else until this is done).
 */
export function ForcePasswordChange() {
  const { user, applySession, logout } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return <Navigate to="/login" replace />;
  const mismatch = confirm.length > 0 && confirm !== next;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch) return;
    setBusy(true);
    setError('');
    try {
      applySession(await api<AuthResponse>('/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } }));
      navigate('/app', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box title="Choose your own password">
      <p className="mb-4 text-sm text-slate-500">
        You signed in with a temporary password{user.loginId ? <> for <b>{user.loginId}</b></> : null}. Choose a new password to continue.
      </p>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <PasswordField label="Temporary password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField label="New password" value={next} onChange={setNext} autoComplete="new-password" loginId={user.loginId} showRules />
        <div>
          <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          {mismatch && <p className="mt-1 text-xs text-rose-600">The passwords do not match.</p>}
        </div>
        <Button type="submit" className="w-full" loading={busy} disabled={mismatch || passwordProblems(next, user.loginId).length > 0}>Save and continue</Button>
        <button type="button" onClick={logout} className="block w-full text-center text-sm text-slate-500 hover:underline">Sign out</button>
      </form>
    </Box>
  );
}
