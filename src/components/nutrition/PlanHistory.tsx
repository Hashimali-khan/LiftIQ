import React from 'react';
import { useActivatePlan, usePlanHistory } from '../../hooks/usePlan';
import { formatDay } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import type { WeightUnit } from '../../lib/units';
import { Notice } from '../form';
import { cardClass, Empty, LoadError, Loading, plainButton } from '../ui';
import { Badge } from './MacroTile';
import { planTitle, SourceBadge } from './PlanCard';

export const PlanHistory: React.FC<{ unit: WeightUnit; disabled: boolean }> = ({ unit, disabled }) => {
  const { data: plans, isPending, error, refetch } = usePlanHistory();
  const activate = useActivatePlan();
  return (
    <section className="space-y-3">
      <h2 className="font-headline text-lg font-bold">Plan history</h2>
      {activate.isError && <Notice kind="error">{`Plan not changed. ${errorMessage(activate.error)}`}</Notice>}
      {isPending ? (
        <Loading label="Loading your plans…" />
      ) : !plans ? (
        <LoadError what="your plans" error={error} onRetry={refetch} />
      ) : plans.length === 0 ? (
        <Empty>Your plans appear here.</Empty>
      ) : (
        <ul className="space-y-2">
          {plans.map((plan) => (
            <li key={plan.id} className={`${cardClass} p-4 flex items-center justify-between gap-3`}>
              <div className="min-w-0 space-y-1">
                <p className="font-headline text-sm font-bold">{planTitle(plan, unit)}</p>
                <p className="text-xs text-outline">
                  {`${formatDay(plan.created_at)} · ${plan.calories.toLocaleString()} kcal · ${plan.protein_g} g protein`}
                </p>
                <SourceBadge source={plan.source} />
              </div>
              {plan.is_active ? (
                <Badge icon="check">Active</Badge>
              ) : (
                <button type="button" disabled={disabled || activate.isPending} onClick={() => activate.mutate(plan.id)}
                  aria-label={`Activate the plan of ${formatDay(plan.created_at)}`} className={plainButton}>
                  {activate.isPending && activate.variables === plan.id ? 'Activating…' : 'Activate'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
