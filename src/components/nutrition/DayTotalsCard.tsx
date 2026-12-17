import React from 'react';
import { Link } from 'react-router-dom';
import { energyBalance, type Balance } from '../../lib/nutrition';
import type { Nutrients, Targets } from '../../types/nutrition';
import { Icon, mainButton } from '../ui';
import { Badge, MacroTile, MACROS } from './MacroTile';

const BALANCE: Record<Balance, { label: string; icon: string }> = {
  empty: { label: 'Nothing logged', icon: 'remove' },
  on_target: { label: 'On target', icon: 'check' },
  deficit: { label: 'In deficit', icon: 'south' },
  surplus: { label: 'In surplus', icon: 'north' },
};

interface DayTotalsCardProps {
  totals: Nutrients;
  entries: number;
  targets: Targets | null;
  /** Shown instead of the plan link while there is no target. */
  children?: React.ReactNode;
}

export const DayTotalsCard: React.FC<DayTotalsCardProps> = ({ totals, entries, targets, children }) => {
  const balance = targets && BALANCE[energyBalance(totals.calories, entries, targets)];
  const left = targets ? Math.round(targets.calories - totals.calories) : 0;
  return (
    <section aria-label="Totals of the day"
      className="relative overflow-hidden rounded-2xl bg-surface-container/70 border border-surface-container-high p-4 sm:p-5 shadow-xl space-y-4">
      <div aria-hidden className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-primary-container/10 blur-3xl pointer-events-none" />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-headline text-[10px] uppercase tracking-wider text-outline font-semibold">Energy intake</span>
            {balance && <Badge icon={balance.icon}>{balance.label}</Badge>}
          </div>
          <p className="mt-1">
            <span className="font-headline text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
              {Math.round(totals.calories).toLocaleString()}
            </span>
            <span className="text-sm text-on-surface-variant/80">
              {targets ? ` / ${targets.calories.toLocaleString()} kcal` : ' kcal'}
            </span>
          </p>
        </div>
        {targets && (
          <div className="text-right shrink-0">
            <p className="font-headline text-[10px] text-outline uppercase tracking-wider font-semibold">{left >= 0 ? 'Remaining' : 'Over by'}</p>
            <p className="mt-1 px-3 py-1 rounded-xl bg-surface-container-high border border-surface-container-highest">
              <span className="font-headline text-lg font-bold text-primary-fixed tabular-nums">{Math.abs(left).toLocaleString()}</span>
              <span className="font-headline text-[10px] text-outline"> kcal</span>
            </p>
          </div>
        )}
      </div>
      <dl className="relative grid grid-cols-2 gap-2.5">
        {MACROS.map(({ key, label, bar }) => {
          const percent = targets && targets[key] > 0 ? Math.round((100 * totals[key]) / targets[key]) : null;
          return (
            <MacroTile key={key} label={label} bar={bar} grams={totals[key]} percent={percent}
              detail={targets ? `/ ${targets[key]} g` : 'g'} percentLabel={percent === null ? undefined : `${percent}%`} />
          );
        })}
      </dl>
      {targets ? (
        <Link to="/nutrition/plan" className="relative inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
          View or change your plan <Icon name="chevron_right" className="text-[16px]" />
        </Link>
      ) : (
        children
      )}
    </section>
  );
};

export const NoPlan: React.FC = () => (
  <div className="relative space-y-3">
    <p className="text-sm text-on-surface-variant">Pick a goal to get your own calorie and macro targets.</p>
    <Link to="/nutrition/plan" className={`${mainButton} w-full`}>Create my nutrition plan</Link>
  </div>
);
