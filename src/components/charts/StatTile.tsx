import React from 'react';
import { cardClass, Icon } from '../ui';

interface StatTileProps {
  label: string;
  value: React.ReactNode;
  /** A second line: the change, the unit or what is missing. */
  detail?: React.ReactNode;
  icon?: string;
  /** 0-100 draws a progress bar. */
  percent?: number | null;
}

export const StatTile: React.FC<StatTileProps> = ({ label, value, detail, icon, percent }) => (
  <div className={`${cardClass} p-3.5 min-w-0`}>
    <dt className="flex items-start justify-between gap-2 text-xs text-outline font-semibold">
      <span>{label}</span>
      {icon && <Icon name={icon} className="text-[18px] text-primary" />}
    </dt>
    <dd className="mt-1.5">
      <span className="block font-headline text-xl sm:text-2xl font-bold tracking-tight break-words">{value}</span>
      {detail && <span className="block text-xs text-on-surface-variant mt-0.5">{detail}</span>}
      {percent != null && (
        <span aria-hidden className="block h-1.5 rounded-full bg-surface-container-highest mt-2 overflow-hidden">
          <span className="block h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
        </span>
      )}
    </dd>
  </div>
);
