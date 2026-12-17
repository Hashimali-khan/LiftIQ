import React from 'react';
import { Link } from 'react-router-dom';
import { useSuggestions } from '../../hooks/useCoach';
import { formatTarget } from '../../lib/coach';
import type { WeightUnit } from '../../lib/units';
import type { Suggestion } from '../../types/coach';
import { cardClass, Empty, Icon, LoadError, Loading } from '../ui';
import { LiftCard } from './LiftCard';

const KINDS: Record<Suggestion['kind'], { label: string; icon: string }> = {
  add_weight: { label: 'More weight', icon: 'arrow_upward' },
  add_reps: { label: 'One more rep', icon: 'add' },
  repeat: { label: 'Repeat', icon: 'replay' },
};

export const OverloadTab: React.FC<{ unit: WeightUnit }> = ({ unit }) => {
  const { data: suggestions, explaining, isPending, error, refetch } = useSuggestions(true);
  if (isPending) return <Loading label="Calculating your next targets…" />;
  if (!suggestions) return <LoadError what="your suggestions" error={error} onRetry={refetch} />;
  if (suggestions.length === 0) {
    return (
      <Empty>
        {'Finish a workout to get your next targets. '}
        <Link to="/workouts" className="text-primary font-bold hover:underline">Go to Workouts</Link>
      </Empty>
    );
  }
  return (
    <>
      <p className="text-sm text-on-surface-variant">
        Your target for the top set the next time you do each exercise, based on your last workout with it. You also see it while you log.
      </p>
      {explaining && <p role="status" className="text-center text-xs text-outline">Vortex AI is explaining these targets…</p>}
      <div className="grid lg:grid-cols-2 gap-3 items-start">
        {suggestions.map((suggestion) => (
          <article key={suggestion.lift.exercise_id} className={`${cardClass} p-4 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="font-headline text-lg font-bold text-secondary">{`Suggested: ${formatTarget(suggestion, unit)}`}</p>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-outline">
                <Icon name={KINDS[suggestion.kind].icon} className="text-[14px]" /> {KINDS[suggestion.kind].label}
              </span>
            </div>
            <LiftCard lift={suggestion.lift} unit={unit} />
            <p className="text-sm text-on-surface-variant break-words">{suggestion.reason}</p>
          </article>
        ))}
      </div>
    </>
  );
};
