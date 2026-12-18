import React from 'react';
import { AccountSection } from '../components/settings/AccountSection';
import { AccountSummary } from '../components/settings/AccountSummary';
import { PasswordSection } from '../components/settings/PasswordSection';
import { PreferencesSection } from '../components/settings/PreferencesSection';
import { ProfileSection } from '../components/settings/ProfileSection';
import { useProfile } from '../hooks/useProfile';

export const SettingsPage: React.FC = () => {
  const { profile } = useProfile();
  if (!profile) return null; // RequireOnboarded has already loaded it.
  return (
    <div className="w-full max-w-lg mx-auto px-4 pt-4 pb-28 space-y-4">
      <AccountSummary />
      <PreferencesSection profile={profile} />
      <ProfileSection profile={profile} />
      <PasswordSection />
      <AccountSection />
    </div>
  );
};
