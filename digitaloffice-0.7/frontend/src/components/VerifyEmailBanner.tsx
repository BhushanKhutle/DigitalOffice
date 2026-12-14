import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Icon } from './icons';
import { useToast } from './Toast';

/** Shown in the workspace while the signed-in user's email is not verified. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!user || user.emailVerified || !user.email) return null;

  const resend = async () => {
    setBusy(true);
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      toast.success(`Verification email sent to ${user.email}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="no-print mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
      <Icon name="alert" className="h-4 w-4 text-amber-600" />
      <span className="min-w-0 flex-1">
        Please verify <b>{user.email}</b>. Until then you cannot accept team invitations.
      </span>
      <span className="flex gap-2">
        <button type="button" onClick={resend} disabled={busy}
          className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-amber-100 disabled:opacity-50">
          {busy ? 'Sending...' : 'Resend email'}
        </button>
        <Link to="/app/account" className="rounded-md px-2.5 py-1 text-xs font-medium underline hover:bg-amber-100">Other ways</Link>
      </span>
    </div>
  );
}
