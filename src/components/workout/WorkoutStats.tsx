import React from 'react';
import { formatMinutes } from '../../lib/dates';
import { formatWeight, type WeightUnit } from '../../lib/units';
import type { WorkoutSummary } from '../../lib/workoutStats';
import { Stat } from '../ui';

export const WorkoutStats: React.FC<{ summary: WorkoutSummary; unit: WeightUnit }> = ({ summary, unit }) => (
  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-surface-container-lowest border border-surface-container">
    <Stat label="Duration" value={formatMinutes(summary.minutes ?? 0)} />
    <Stat label="Volume" value={formatWeight(summary.volumeKg, unit, 0)} />
    <Stat label="Working sets" value={summary.workingSets} />
    <Stat label="PRs" value={summary.prs} accent />
  </dl>
);
