import { useId, useState } from 'react';
import { inputCls } from './ui';

/** Same rules as the backend PasswordPolicy (the server checks again; this is only a hint). */
export function passwordProblems(pw: string, loginId?: string): string[] {
  const out: string[] = [];
  if (pw.length < 10) out.push('At least 10 characters');
  if (pw.length > 0 && new Set(pw).size < 4) out.push('Use more different characters');
  const id = (loginId ?? '').toLowerCase();
  const local = id.includes('@') ? id.slice(0, id.indexOf('@')) : id;
  if (local.length >= 3 && pw.toLowerCase().includes(local)) out.push('Must not contain your user ID');
  return out;
}

/** Password input with show/hide toggle and optional live rule hints. */
export function PasswordField({ label, value, onChange, autoComplete, loginId, showRules = false, required = true, id: idProp }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  loginId?: string;
  showRules?: boolean;
  required?: boolean;
  id?: string;
}) {
  const [show, setShow] = useState(false);
  const autoId = useId();
  const id = idProp ?? autoId;
  const problems = showRules ? passwordProblems(value, loginId) : [];
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <div className="relative">
        <input id={id} className={`${inputCls} min-h-12 text-base sm:text-sm pr-16`} type={show ? 'text' : 'password'} value={value} required={required}
          autoComplete={autoComplete} maxLength={128} onChange={(e) => onChange(e.target.value)}
          aria-describedby={showRules ? `${id}-rules` : undefined} />
        <button type="button" onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-0 min-w-14 px-3 text-sm font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-r-md"
          aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {showRules && (
        <ul id={`${id}-rules`} className="mt-1 space-y-0.5 text-xs">
          {['At least 10 characters', 'Use more different characters', 'Must not contain your user ID'].map((r) => {
            const bad = problems.includes(r);
            if (r === 'Use more different characters' && !bad) return null;
            if (r === 'Must not contain your user ID' && !bad) return null;
            return (
              <li key={r} className={value && !bad ? 'text-emerald-600' : value ? 'text-rose-600' : 'text-slate-400'}>
                {value && !bad ? '✓ ' : ''}{r}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
