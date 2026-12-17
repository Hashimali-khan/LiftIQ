import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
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

// TEMPORARY until the Stage 1 wizard exists: lets a user past the placeholder page for
// this browser tab without marking them as onboarded in the database.
const SKIP_KEY = 'liftiq:onboarding-skipped';
export const skipOnboarding = () => sessionStorage.setItem(SKIP_KEY, '1');

/** Signed-in users who have finished onboarding. Nested inside RequireUser. */
export const RequireOnboarded: React.FC = () => {
  const { profile, profileStatus, refreshProfile } = useAuth();
  if (profileStatus === 'loading') return <FullScreenMessage title="Loading your profile…" spinner />;
  if (profileStatus === 'error') {
    return (
      <FullScreenMessage title="We couldn't load your profile.">
        <button onClick={() => void refreshProfile()} className={primaryButton}>Try again</button>
      </FullScreenMessage>
    );
  }
  if (!profile?.onboarded_at && !sessionStorage.getItem(SKIP_KEY)) {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
};
