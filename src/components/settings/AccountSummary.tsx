import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMe } from '../../hooks/useMe';
import { useProfile } from '../../hooks/useProfile';
import { formatDay } from '../../lib/dates';
import { GOALS } from '../../lib/profileSchema';
import { formatWeight } from '../../lib/units';

export const AccountSummary: React.FC = () => {
  const { user } = useAuth();
  const { profile, displayName, unit } = useProfile();
  const { data, isPending, isError, refetch } = useMe();

  const fromServer = (value: (me: NonNullable<typeof data>) => string) =>
    data ? value(data) : isPending ? 'Loading…' : 'Unavailable';

  const rows = [
    ['Latest weight', fromServer(({ latest_weight: w }) => (w ? `${formatWeight(w.weight_kg, unit)} on ${formatDay(w.measured_on)}` : 'No weigh-ins yet'))],
    ['Goal weight', profile?.goal_weight_kg ? formatWeight(profile.goal_weight_kg, unit) : 'Not set'],
    ['Goal', GOALS.find(({ value }) => value === profile?.goal)?.label ?? 'Not set'],
    ['Nutrition plan', fromServer(({ active_plan: p }) => (p ? `${p.calories} kcal · ${p.protein_g} g protein` : 'No plan yet'))],
  ];

  return (
    <section className="bg-[#1c1b1d] border border-[#2a2a2c] rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-3">
        <div aria-hidden className="w-14 h-14 shrink-0 rounded-full bg-[#0e0e10] border-2 border-[#f97316] flex items-center justify-center text-xl font-bold font-['Space_Grotesk'] text-[#f97316]">
          {displayName.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1 className="font-['Space_Grotesk'] text-lg font-bold text-[#e5e1e4] truncate">{displayName}</h1>
          <p className="text-xs text-[#a78b7d] truncate">{user?.email}</p>
        </div>
      </div>
      <dl className="bg-[#0e0e10] border border-[#201f22] rounded-xl px-4 divide-y divide-[#201f22] text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-3">
            <dt className="text-[#a78b7d]">{label}</dt>
            <dd className="font-bold text-[#e5e1e4] text-right">{value}</dd>
          </div>
        ))}
      </dl>
      {isError && !data && (
        <p className="text-xs text-red-300">
          Some details couldn&apos;t be loaded.{' '}
          <button type="button" onClick={() => void refetch()} className="font-bold underline cursor-pointer">Try again</button>
        </p>
      )}
    </section>
  );
};
