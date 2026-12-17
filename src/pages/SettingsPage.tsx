import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

/** Account summary and sign-out. Stage 1 adds editing, password change and deletion. */
export const SettingsPage: React.FC = () => {
  const { user, profile, displayName, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const rows = [
    ['Goal weight', profile?.goal_weight_kg ? `${profile.goal_weight_kg} kg` : 'Not set'],
    ['Units', profile?.unit_pref ?? 'kg'],
    ['Activity level', profile?.activity_level ?? 'Not set'],
  ];

  return (
    <div className="w-full max-w-lg mx-auto px-4 pt-4 pb-28 space-y-4">
      <section className="bg-[#1c1b1d] border border-[#2a2a2c] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-full bg-[#0e0e10] border-2 border-[#f97316] flex items-center justify-center text-xl font-bold font-['Space_Grotesk'] text-[#f97316]">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="font-['Space_Grotesk'] text-lg font-bold text-[#e5e1e4] truncate">{displayName}</h1>
            <p className="text-xs text-[#a78b7d] truncate">{user?.email}</p>
          </div>
        </div>
        <dl className="bg-[#0e0e10] border border-[#201f22] rounded-xl px-4 divide-y divide-[#201f22] text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between py-3">
              <dt className="text-[#a78b7d]">{label}</dt>
              <dd className="font-bold text-[#e5e1e4] capitalize">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          disabled={signingOut}
          onClick={() => {
            setSigningOut(true);
            void signOut().finally(() => setSigningOut(false));
          }}
          className="w-full py-3 rounded-full bg-red-950/60 hover:bg-red-900/80 text-red-300 font-['Space_Grotesk'] text-xs font-semibold border border-red-800/40 cursor-pointer disabled:opacity-50"
        >
          Sign out
        </button>
      </section>
    </div>
  );
};
