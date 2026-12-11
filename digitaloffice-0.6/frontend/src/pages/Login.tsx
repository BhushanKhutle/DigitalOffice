import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GoogleButton } from '../components/GoogleButton';
import { Alert, Button, Field, inputCls, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth, type AuthConfig } from '../lib/auth';

const DEMO_EMAIL = 'demo@digitaloffice.work';

export default function Login() {
  const { user, loginWithGoogle, devLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/app';

  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('dev@digitaloffice.local');
  const [name, setName] = useState('Dev User');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<AuthConfig>('/auth/config')
      .then(setConfig)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const onGoogle = useCallback(
    async (credential: string) => {
      setError('');
      try {
        await loginWithGoogle(credential);
        navigate(from, { replace: true });
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [loginWithGoogle, navigate, from],
  );

  const onDev = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await devLogin(email, name);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onDemo = async () => {
    setBusy(true);
    setError('');
    try {
      await devLogin(DEMO_EMAIL, 'Demo User');
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (user) return <Navigate to={from} replace />;

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold">Sign in to DigitalOffice</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign-in is only needed for business tools and cloud features. Sheet, Writer and PDF work without an account.
        </p>
        <div className="mt-6">
          {error && <Alert>{error}</Alert>}
          {!config && !error && <Spinner />}
          {config?.googleEnabled && config.googleClientId && (
            <GoogleButton clientId={config.googleClientId} onCredential={onGoogle} onError={setError} />
          )}
          {config?.devLoginEnabled && (
            <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-center">
              <Button onClick={onDemo} disabled={busy} className="w-full">
                Continue as Demo User
              </Button>
              <p className="mt-2 text-xs text-indigo-700">
                Opens "Demo Traders" with sample customers, products, invoices, sales and expenses.
              </p>
            </div>
          )}
          {config?.devLoginEnabled && (
            <form onSubmit={onDev} className="mt-6 space-y-3 border-t border-dashed border-slate-200 pt-6">
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-600">Or sign in as another test user</div>
              <Field label="Email">
                <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </Field>
              <Field label="Name">
                <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? 'Signing in...' : 'Sign in (dev)'}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
