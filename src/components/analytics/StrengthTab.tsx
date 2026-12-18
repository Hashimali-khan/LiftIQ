import React, { useState } from 'react';
import { useProfile } from '../../hooks/useProfile';
import { useExerciseTrend, useTrainedExercises } from '../../hooks/useStats';
import { formatDay } from '../../lib/dates';
import { formatWeight, formatWeightChange, fromKg } from '../../lib/units';
import type { RangeKey } from '../../types/stats';
import { ChartCard } from '../charts/ChartCard';
import { StatTile } from '../charts/StatTile';
import { TimeChart } from '../charts/TimeChart';
import { Field, inputClass } from '../form';
import { Empty, LoadError, Loading } from '../ui';

export const StrengthTab: React.FC<{ range: RangeKey }> = ({ range }) => {
  const { unit } = useProfile();
  const exercises = useTrainedExercises();
  const [chosen, setChosen] = useState<string>();
  const id = chosen ?? exercises.data?.[0]?.id; // the most trained one
  const trend = useExerciseTrend(id, range);

  if (exercises.isPending) return <Loading label="Loading your exercises…" />;
  if (!exercises.data) return <LoadError what="your exercises" error={exercises.error} onRetry={exercises.refetch} />;
  if (exercises.data.length === 0) return <Empty>No working sets yet. Your strength per exercise appears after your first workout.</Empty>;

  const sessions = trend.data?.sessions ?? [];
  const rated = sessions.filter((session) => session.best_e1rm_kg !== null);
  const best = Math.max(...rated.map((session) => session.best_e1rm_kg!));
  const topSet = ({ top_weight_kg, top_reps }: (typeof sessions)[number]) => `${formatWeight(top_weight_kg, unit, 2)} × ${top_reps}`;
  const e1rm = (kg: number | null) => (kg === null ? '–' : formatWeight(kg, unit));

  return (
    <>
      <Field label="Exercise">
        {(props) => (
          <select {...props} value={id} onChange={(event) => setChosen(event.target.value)} className={inputClass}>
            {exercises.data.map(({ id: value, name, sessions: count }) => (
              <option key={value} value={value}>{`${name} (${count} ${count === 1 ? 'workout' : 'workouts'})`}</option>
            ))}
          </select>
        )}
      </Field>
      {trend.isPending ? (
        <Loading label="Loading your strength…" />
      ) : !trend.data ? (
        <LoadError what="this exercise" error={trend.error} onRetry={trend.refetch} />
      ) : sessions.length === 0 ? (
        <Empty>{`${trend.data.name} was not trained in this range.`}</Empty>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2.5">
            <StatTile label="Best estimated 1RM" icon="military_tech" value={rated.length ? e1rm(best) : '–'}
              detail={rated.length ? 'In this range' : 'Needs a weighted set of 12 reps or fewer'} />
            <StatTile label="Change in this range" icon="trending_up"
              value={rated.length > 1 ? formatWeightChange(rated.at(-1)!.best_e1rm_kg! - rated[0].best_e1rm_kg!, unit) : '–'}
              detail={rated.length > 1 ? 'First to last workout' : 'Needs 2 workouts'} />
          </dl>
          <ChartCard title={trend.data.name} stale={trend.isPlaceholderData}
            note={`Best estimated one-rep max per workout, in ${unit}. Calculated from sets of 1 to 12 reps.`}
            table={{
              columns: ['Workout', 'Estimated 1RM', 'Top set'],
              rows: [...sessions].reverse().map((session) => [formatDay(session.date), e1rm(session.best_e1rm_kg), topSet(session)]),
            }}>
            {rated.length < 2 ? (
              <p className="py-10 text-center text-sm text-outline">The line appears after two workouts with this exercise.</p>
            ) : (
              <TimeChart points={rated.map((session) => ({
                id: session.session_id,
                date: session.date,
                line: fromKg(session.best_e1rm_kg!, unit),
                title: formatDay(session.date),
                rows: [
                  { label: 'estimated 1RM', value: e1rm(session.best_e1rm_kg) },
                  { label: 'top set', value: topSet(session) },
                ],
              }))} />
            )}
          </ChartCard>
        </>
      )}
    </>
  );
};
