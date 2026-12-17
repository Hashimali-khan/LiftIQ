import React from 'react';
import { formatWeight, inputDecimals, type WeightUnit } from '../../lib/units';
import { isPr } from '../../lib/workoutStats';
import type { LoggedSet, SetValues } from '../../types/workout';

/** '80 kg × 8' */
export const formatSet = (set: Pick<SetValues, 'weight_kg' | 'reps'>, unit: WeightUnit) =>
  `${formatWeight(set.weight_kg, unit, inputDecimals(unit))} × ${set.reps}`;

/** '80 kg × 8 · RIR 2 · Warm-up · PR' */
export const SetText: React.FC<{ set: LoggedSet; unit: WeightUnit }> = ({ set, unit }) => (
  <span className="text-sm tabular-nums">
    {formatSet(set, unit)}
    <span className="text-xs text-outline">
      {set.rir !== null && ` · RIR ${set.rir}`}
      {set.is_warmup && ' · Warm-up'}
    </span>
    {isPr(set) && <span className="text-xs font-bold text-primary-container"> · PR</span>}
  </span>
);

export const SetList: React.FC<{ sets: LoggedSet[]; unit: WeightUnit }> = ({ sets, unit }) => (
  <ul>
    {sets.map((set) => <li key={set.id}><SetText set={set} unit={unit} /></li>)}
  </ul>
);
