import React from 'react';
import { Icon } from '../ui';

export const MACROS = [
  { key: 'protein_g', label: 'Protein', bar: 'bg-secondary' },
  { key: 'carbs_g', label: 'Carbs', bar: 'bg-primary-container' },
  { key: 'fat_g', label: 'Fat', bar: 'bg-primary' },
  { key: 'fiber_g', label: 'Fiber', bar: 'bg-tertiary' },
] as const;

interface MacroTileProps {
  label: string;
  bar: string;
  grams: number;
  /** Small text after the grams. */
  detail?: string;
  /** Fills the bar. Above 100 the bar stays full. Null draws no bar. */
  percent: number | null;
  percentLabel?: string;
}

export const MacroTile: React.FC<MacroTileProps> = ({ label, bar, grams, detail, percent, percentLabel }) => (
  <div className="p-3 rounded-xl bg-surface-container-lowest/80 border border-surface-container">
    <dt className="flex items-center justify-between gap-2 font-headline text-[10px] uppercase tracking-wider text-outline font-semibold">
      <span>{label}</span>
      {percentLabel && <span className="text-xs text-on-surface-variant normal-case tracking-normal">{percentLabel}</span>}
    </dt>
    <dd className="mt-1">
      <span className="font-headline text-xl font-bold tabular-nums">{Math.round(grams)}</span>
      <span className="text-xs text-outline">{` ${detail ?? 'g'}`}</span>
      {percent !== null && (
        <span aria-hidden className="block w-full h-1.5 rounded-full bg-surface-container-highest mt-2 overflow-hidden">
          <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
        </span>
      )}
    </dd>
  </div>
);

export const Badge: React.FC<{ icon?: string; children: React.ReactNode }> = ({ icon, children }) => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container-high border border-surface-container-highest text-on-surface font-headline text-[10px] font-bold whitespace-nowrap">
    {icon && <Icon name={icon} className="text-[13px]" />}
    {children}
  </span>
);
