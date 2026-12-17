import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useProfile } from '../hooks/useProfile';
import { FullScreenMessage, primaryButton } from './FullScreenMessage';

/** Signed-out users only: /login and /register. */
export const GuestOnly: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenMessage title="Loading…" spinner />;
  return user ? <Navigate to="/today" replace /> : <Outlet />;
};

/** Signed-in users only. */
export const RequireUser: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenMessage title="Loading…" spinner />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
};

/** Signed-in users who have finished onboarding. Nested inside RequireUser. */
export const RequireOnboarded: React.FC = () => {
  const { data, isPending, isFetching, refetch } = useProfile();
  if (isPending || (data === undefined && isFetching)) {
    return <FullScreenMessage title="Loading your profile…" spinner />;
  }
  // A failed background refresh keeps the cached profile, so an open screen is never torn down.
  if (data === undefined) {
    return (
      <FullScreenMessage title="We couldn't load your profile.">
        <button onClick={() => void refetch()} className={primaryButton}>Try again</button>
      </FullScreenMessage>
    );
  }
  return data?.onboarded_at ? <Outlet /> : <Navigate to="/onboarding" replace />;
};
