import React from 'react';
import { formatWeight, type WeightUnit } from '../../lib/units';
import type { MuscleVolume } from '../../types/stats';
import { vocabLabel } from '../../types/vocab';

/** Every number is written next to its bar, so this needs no table. */
export const MuscleBars: React.FC<{ muscles: MuscleVolume[]; unit: WeightUnit }> = ({ muscles, unit }) => {
  const top = Math.max(1, ...muscles.map(({ volume_kg }) => volume_kg));
  return (
    <ul className="space-y-2.5">
      {muscles.map(({ muscle_group, volume_kg, working_sets }) => (
        <li key={muscle_group}>
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="font-semibold">{vocabLabel(muscle_group)}</span>
            <span className="text-outline tabular-nums">
              <strong className="text-on-surface">{formatWeight(volume_kg, unit, 0)}</strong>
              {` · ${working_sets} ${working_sets === 1 ? 'set' : 'sets'}`}
            </span>
          </div>
          <div aria-hidden className="mt-1 h-2 rounded-r bg-surface-container-high">
            <div className="h-full rounded-r bg-chart-bar" style={{ width: `${(100 * volume_kg) / top}%`, opacity: 0.45 + (0.55 * volume_kg) / top }} />
          </div>
        </li>
      ))}
    </ul>
  );
};
