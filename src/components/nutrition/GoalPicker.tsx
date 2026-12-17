import React from 'react';
import { GOALS, PACE_LIMITS, type Goal } from '../../lib/profileSchema';
import { fromKg, type WeightUnit } from '../../lib/units';
import { Choice, Field } from '../form';

interface GoalPickerProps {
  goal: Goal | undefined;
  paceKg: number;
  unit: WeightUnit;
  onChange: (goal: Goal, paceKg: number) => void;
  goalError?: string;
  paceError?: string;
  disabled?: boolean;
}

export const formatPace = (paceKg: number, unit: WeightUnit) => `${fromKg(paceKg, unit, 2)} ${unit} per week`;

/** The goal, and a pace limited to the safe range of that goal. */
export const GoalPicker: React.FC<GoalPickerProps> = ({ goal, paceKg, unit, onChange, goalError, paceError, disabled }) => {
  const limits = goal && PACE_LIMITS[goal];
  return (
    <>
      <Choice label="Goal" options={GOALS} value={goal} error={goalError} disabled={disabled}
        onChange={(next) => onChange(next, PACE_LIMITS[next]?.initial ?? 0)} />
      {goal && limits && (
        <Field label="Pace" error={paceError}>
          {(props) => (
            <div className="space-y-1">
              <input {...props} type="range" min={limits.min} max={limits.max} step={0.05} value={paceKg} disabled={disabled}
                aria-valuetext={formatPace(paceKg, unit)} className="w-full accent-primary-container"
                onChange={(event) => onChange(goal, Number(event.target.value))} />
              <p className="flex justify-between gap-2 text-xs text-outline">
                <span>{formatPace(limits.min, unit)}</span>
                <span className="font-headline text-sm font-bold text-primary">{formatPace(paceKg, unit)}</span>
                <span>{formatPace(limits.max, unit)}</span>
              </p>
            </div>
          )}
        </Field>
      )}
    </>
  );
};
