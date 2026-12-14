import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ForcePasswordChange } from '../pages/AuthPages';
import { Spinner } from './ui';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // Temporary password: nothing else is usable until a new password is chosen (the API enforces this too).
  if (user.mustChangePassword) return <ForcePasswordChange />;
  return <>{children}</>;
}
