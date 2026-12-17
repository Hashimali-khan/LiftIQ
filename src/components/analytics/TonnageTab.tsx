import React from 'react';
import { useProfile } from '../../hooks/useProfile';
import { useMuscleVolume, useWeeklyVolume } from '../../hooks/useStats';
import { formatShortDay } from '../../lib/dates';
import { formatWeight, fromKg } from '../../lib/units';
import { RANGE_LABELS, type RangeOf } from './ranges';
import { ChartCard } from '../charts/ChartCard';
import { ColumnChart } from '../charts/ColumnChart';
import { MuscleBars } from '../charts/MuscleBars';
import { Empty, LoadError, Loading } from '../ui';

const WEEKS: Record<RangeOf<'tonnage'>, number> = { '1m': 5, '3m': 13, '1y': 52 };

export const TonnageTab: React.FC<{ range: RangeOf<'tonnage'> }> = ({ range }) => {
  const { unit } = useProfile();
  const weekly = useWeeklyVolume(WEEKS[range]);
  const muscles = useMuscleVolume(range);

  // Weeks before the first workout would only be empty space.
  const first = weekly.data?.findIndex((week) => week.sessions > 0) ?? -1;
  const weeks = first < 0 ? [] : weekly.data!.slice(first);
  const span = ({ start, end }: { start: string; end: string }) => `${formatShortDay(start)} – ${formatShortDay(end)}`;

  return (
    <>
      {weekly.isPending ? (
        <Loading label="Loading your training volume…" />
      ) : !weekly.data ? (
        <LoadError what="your training volume" error={weekly.error} onRetry={weekly.refetch} />
      ) : weeks.length === 0 ? (
        <Empty>No workouts in this range. Your volume per week appears after your first one.</Empty>
      ) : (
        <ChartCard title="Volume per week" stale={weekly.isPlaceholderData}
          note={`Weight × reps of working sets, in ${unit}. Weeks start on Monday, and the last one is still running.`}
          table={{
            columns: ['Week', 'Volume', 'Workouts', 'Sets'],
            rows: [...weeks].reverse().map((week) => [span(week), formatWeight(week.volume_kg, unit, 0), week.sessions, week.working_sets]),
          }}>
          <ColumnChart columns={weeks.map((week) => ({
            label: formatShortDay(week.start),
            title: span(week),
            value: fromKg(week.volume_kg, unit, 0),
            rows: [
              { label: 'volume', value: formatWeight(week.volume_kg, unit, 0) },
              { label: week.sessions === 1 ? 'workout' : 'workouts', value: String(week.sessions) },
              { label: 'working sets', value: String(week.working_sets) },
            ],
          }))} />
        </ChartCard>
      )}

      {muscles.isPending ? (
        <Loading label="Loading your muscle groups…" />
      ) : !muscles.data ? (
        <LoadError what="your muscle groups" error={muscles.error} onRetry={muscles.refetch} />
      ) : muscles.data.muscles.length > 0 && (
        <ChartCard title="Volume by muscle group" stale={muscles.isPlaceholderData}
          note={`${RANGE_LABELS[range]} · ${formatWeight(muscles.data.total_kg, unit, 0)} in total`}>
          <MuscleBars muscles={muscles.data.muscles} unit={unit} />
        </ChartCard>
      )}
    </>
  );
};
