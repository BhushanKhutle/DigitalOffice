import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { GoogleButton } from '../components/GoogleButton';
import { PasswordField, passwordProblems } from '../components/PasswordField';
import { Alert, Button, Field, inputCls } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth, type AuthConfig } from '../lib/auth';

/** Self sign-up: email (= user ID) + password. The email is verified afterwards (link or Google). */
export default function Register() {
  const { user, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<AuthConfig>('/auth/config').then(setConfig).catch(() => undefined);
  }, []);

  const onGoogle = useCallback(async (credential: string) => {
    setError('');
    try {
      await loginWithGoogle(credential);
      navigate('/app', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [loginWithGoogle, navigate]);

  if (user) return <Navigate to="/app" replace />;

  const mismatch = confirm.length > 0 && confirm !== password;
  const weak = passwordProblems(password, email).length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await register(email, password, name);
      navigate('/app', { replace: true }); // new users land on Business Profile setup; a banner asks to verify the email
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 py-6 sm:py-16">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold sm:text-2xl">Create your DigitalOffice account</h1>
        <p className="mt-1 text-sm text-slate-500">Your email is your user ID. We will ask you to confirm it.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Your name">
            <input className={`${inputCls} min-h-12 text-base sm:text-sm`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={200} required />
          </Field>
          <Field label="Email (user ID)">
            <input className={`${inputCls} min-h-12 text-base sm:text-sm`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
              autoCapitalize="none" spellCheck={false} maxLength={320} required />
          </Field>
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="new-password" loginId={email} showRules />
          <div>
            <PasswordField label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            {mismatch && <p className="mt-1 text-xs text-rose-600">The passwords do not match.</p>}
          </div>
          <Button type="submit" className="min-h-12 w-full" loading={busy} disabled={mismatch || weak || !email || !name}>Create account</Button>
        </form>

        {config?.googleEnabled && config.googleClientId && (
          <>
            <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
            </div>
            <GoogleButton clientId={config.googleClientId} onCredential={onGoogle} onError={setError} />
            <p className="mt-2 text-center text-xs text-slate-500">Signing up with Google confirms your email immediately.</p>
          </>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account? <Link to="/login" className="font-medium text-indigo-600 hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
