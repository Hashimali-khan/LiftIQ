import React from 'react';
import { Link } from 'react-router-dom';
import { usePlateaus } from '../../hooks/useCoach';
import { plateauText, plateauTitle } from '../../lib/coach';
import type { WeightUnit } from '../../lib/units';
import { cardClass, Empty, Icon, LoadError, Loading } from '../ui';
import { LiftCard } from './LiftCard';

export const PlateauTab: React.FC<{ unit: WeightUnit }> = ({ unit }) => {
  const { data: alerts, explaining, isPending, error, refetch } = usePlateaus(true);
  if (isPending) return <Loading label="Checking your progress…" />;
  if (!alerts) return <LoadError what="your plateaus" error={error} onRetry={refetch} />;
  return (
    <>
      {alerts.length === 0 && (
        <Empty>No plateau found. Lifts need at least 4 workouts over 3 weeks, and body weight needs 3 weeks of weigh-ins, before they can be judged.</Empty>
      )}
      {alerts.map((alert) => (
        <article key={alert.kind === 'weight' ? 'weight' : alert.lift.exercise_id} className={`${cardClass} p-4 sm:p-5 space-y-3`}>
          <h2 className="font-headline text-base font-bold flex items-start gap-2">
            <Icon name="trending_flat" className="text-[22px] text-error" />
            <span className="min-w-0 break-words">{plateauTitle(alert)}</span>
          </h2>
          <p className="text-sm text-on-surface-variant">{plateauText(alert, unit)}</p>
          {alert.kind === 'strength' && <LiftCard lift={alert.lift} unit={unit} />}
          <div className="rounded-xl bg-secondary/10 border border-secondary/30 p-3">
            <p className="font-headline text-xs font-bold text-secondary">What to try</p>
            <p className="text-sm break-words">{alert.advice}</p>
          </div>
          {alert.kind === 'weight' && (
            <Link to="/nutrition/plan" className="inline-block text-sm font-bold text-primary hover:underline">Open your nutrition plan</Link>
          )}
        </article>
      ))}
      {explaining && <p role="status" className="text-center text-xs text-outline">Vortex AI is adding advice…</p>}
      <p className="text-xs text-outline">
        A lift counts as stalled when its best estimated 1RM has not risen by 1% over at least 4 workouts and 3 weeks. Body weight counts when its 7-day average moved less than {unit === 'lb' ? '0.4 lb' : '0.2 kg'} in 3 weeks while you want to lose or gain.
      </p>
    </>
  );
};
