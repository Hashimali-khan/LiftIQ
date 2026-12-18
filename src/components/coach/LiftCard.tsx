import React from 'react';
import { liftText } from '../../lib/coach';
import { formatDay } from '../../lib/dates';
import { formatWeight, type WeightUnit } from '../../lib/units';
import type { Lift } from '../../types/coach';

const WIDTH = 120;
const HEIGHT = 32;

/** The estimated 1RM of each workout, at real distances in time. */
const Sparkline: React.FC<{ lift: Lift; unit: WeightUnit }> = ({ lift, unit }) => {
  const values = lift.history.map((point) => point.e1rm_kg);
  const times = lift.history.map((point) => Date.parse(point.date));
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const [first, last] = [times[0], times[times.length - 1]];
  const points = values.map((value, i) => [
    4 + ((times[i] - first) / (last - first || 1)) * (WIDTH - 8),
    high === low ? HEIGHT / 2 : HEIGHT - 4 - ((value - low) / (high - low)) * (HEIGHT - 8),
  ]);
  const [endX, endY] = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-28 h-8 shrink-0" role="img"
      aria-label={`Estimated 1RM from ${formatWeight(values[0], unit)} to ${formatWeight(values[values.length - 1], unit)} in ${values.length} workouts`}>
      <polyline points={points.map((point) => point.join(',')).join(' ')} fill="none" stroke="var(--color-chart-line)"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={endX} cy={endY} r="3.5" fill="var(--color-chart-line)" />
    </svg>
  );
};

/** Real numbers of one exercise: the last top set, its estimated 1RM and how that has moved. */
export const LiftCard: React.FC<{ lift: Lift; unit: WeightUnit }> = ({ lift, unit }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-container border border-surface-container-highest p-3">
    <div className="min-w-0">
      <p className="font-headline text-sm font-bold break-words">{lift.exercise_name}</p>
      <p className="text-xs text-on-surface-variant">{liftText(lift, unit)}</p>
      <p className="text-[11px] text-outline">{formatDay(lift.date)}</p>
    </div>
    {lift.history.length > 1 && <Sparkline lift={lift} unit={unit} />}
  </div>
);
