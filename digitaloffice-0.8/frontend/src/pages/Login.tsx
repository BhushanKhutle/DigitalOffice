import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GoogleButton } from '../components/GoogleButton';
import { PasswordField } from '../components/PasswordField';
import { Alert, Button, Field, inputCls, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth, type AuthConfig } from '../lib/auth';

const DEMO_EMAIL = 'demo@digitaloffice.work';

export default function Login() {
  const { user, login, loginWithGoogle, devLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/app';

  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [error, setError] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [devEmail, setDevEmail] = useState('dev@digitaloffice.local');
  const [devName, setDevName] = useState('Dev User');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<AuthConfig>('/auth/config')
      .then(setConfig)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const done = useCallback(() => navigate(from, { replace: true }), [navigate, from]);

  const onGoogle = useCallback(
    async (credential: string) => {
      setError('');
      try {
        await loginWithGoogle(credential);
        done();
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [loginWithGoogle, done],
  );

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      done();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onPassword = (e: FormEvent) => {
    e.preventDefault();
    run(() => login(loginId, password));
  };

  // After sign-in with a temporary password, RequireAuth sends the user to /change-password.
  if (user) return <Navigate to={from} replace />;

  return (
    <div className="mx-auto w-full max-w-md px-4 py-6 sm:py-16">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold sm:text-2xl">Sign in to DigitalOffice</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign-in is only needed for business tools and cloud features. Sheet, Writer and PDF work without an account.
        </p>
        <div className="mt-6">
          {error && <Alert>{error}</Alert>}
          {!config && !error && <Spinner />}

          {config && (
            <form onSubmit={onPassword} className="space-y-4" noValidate={false}>
              <Field label="User ID or email">
                <input className={`${inputCls} min-h-12 text-base sm:text-sm`} value={loginId} onChange={(e) => setLoginId(e.target.value)} required
                  autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={320} />
              </Field>
              <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
              <div className="flex justify-end">
                <Link to="/forgot-password" className="text-xs font-medium text-indigo-600 hover:underline">Forgot password?</Link>
              </div>
              <Button type="submit" className="min-h-12 w-full" loading={busy}>Sign in</Button>
            </form>
          )}

          {config?.googleEnabled && config.googleClientId && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
              </div>
              <GoogleButton clientId={config.googleClientId} onCredential={onGoogle} onError={setError} />
            </>
          )}

          {config?.registrationEnabled !== false && config && (
            <p className="mt-6 text-center text-sm text-slate-600">
              New to DigitalOffice? <Link to="/register" className="font-medium text-indigo-600 hover:underline">Create an account</Link>
            </p>
          )}

          {config?.devLoginEnabled && (
            <div className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-center">
              <Button onClick={() => run(() => devLogin(DEMO_EMAIL, 'Demo User'))} disabled={busy} className="w-full">
                Continue as Demo User
              </Button>
              <p className="mt-2 text-xs text-indigo-700">
                Development only. Opens "Demo Traders" with sample data.
              </p>
            </div>
          )}
          {config?.devLoginEnabled && (
            <details className="mt-4 rounded-lg border border-dashed border-amber-300 p-3">
              <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-amber-700">Dev: sign in as another test user</summary>
              <form onSubmit={(e) => { e.preventDefault(); run(() => devLogin(devEmail, devName)); }} className="mt-3 space-y-3">
                <Field label="Email">
                  <input className={inputCls} type="email" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} required />
                </Field>
                <Field label="Name">
                  <input className={inputCls} value={devName} onChange={(e) => setDevName(e.target.value)} />
                </Field>
                <Button type="submit" variant="secondary" disabled={busy} className="w-full">Sign in (dev)</Button>
              </form>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
