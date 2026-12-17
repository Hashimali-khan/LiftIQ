import React, { useState } from 'react';
import { useSaveWeighIn, useWeighIn } from '../../hooks/useWeights';
import { formatDay, localDateISO } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import { formatWeight, fromKg, toKg, type WeightUnit } from '../../lib/units';
import { MAX_WEIGHT_KG, MIN_WEIGHT_KG, weighInProblem } from '../../lib/weight';
import type { WeightEntry } from '../../types/stats';
import { inputClass, Notice, WeightInput } from '../form';
import { mainButton } from '../ui';

const FASTED = 'Fasted AM';
const OTHER = 'Non-standard';
const stepButton =
  'w-12 h-12 shrink-0 rounded-xl bg-surface-container-high border border-surface-container-highest font-headline text-base font-bold active:scale-95 transition-transform cursor-pointer disabled:opacity-40';

interface WeighInFormProps {
  unit: WeightUnit;
  /** Edit this weigh-in: the date is fixed. */
  entry?: WeightEntry;
  /** Where the stepper starts on a day without a weigh-in. */
  latestKg?: number;
  onSaved: (message: string) => void;
}

export const WeighInForm: React.FC<WeighInFormProps> = ({ unit, entry, latestKg, onSaved }) => {
  const today = localDateISO();
  const [day, setDay] = useState(entry?.measured_on ?? today);
  // Undefined until the user changes them, so they follow the chosen day.
  const [typedKg, setTypedKg] = useState<number | null>();
  const [typedFasted, setTypedFasted] = useState<boolean>();
  const [problem, setProblem] = useState<string | null>(null);
  const saved = useWeighIn(entry ? '' : day);
  const save = useSaveWeighIn();

  const existing = entry ?? saved.data ?? undefined;
  const kg = typedKg === undefined ? existing?.weight_kg ?? latestKg ?? null : typedKg;
  const fasted = typedFasted ?? (existing ? existing.note === FASTED : true);

  const change = (next: number | null) => {
    setTypedKg(next);
    setProblem(null);
    if (!save.isPending) save.reset();
  };
  // One step is 0.1 of the unit the user sees.
  const step = (direction: 1 | -1) => {
    if (kg === null) return;
    change(Math.min(MAX_WEIGHT_KG, Math.max(MIN_WEIGHT_KG, toKg(fromKg(kg, unit) + direction * 0.1, unit))));
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = weighInProblem(day, kg, today, unit);
    setProblem(found);
    if (found || kg === null) return;
    save.mutate({ measured_on: day, weight_kg: kg, note: fasted ? FASTED : OTHER }, {
      onSuccess: (row) => {
        setTypedKg(undefined);
        setTypedFasted(undefined);
        onSaved(`${formatWeight(row.weight_kg, unit)} saved for ${formatDay(row.measured_on)}.`);
      },
    });
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      {!entry && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-lg font-bold">Weigh-in</h2>
          <input type="date" aria-label="Date of the weigh-in" max={today} value={day} className={`${inputClass} !w-auto !py-1.5`}
            onChange={(event) => {
              setDay(event.target.value);
              setTypedKg(undefined);
              setTypedFasted(undefined);
              setProblem(null);
              save.reset();
            }} />
        </div>
      )}
      <div className="flex items-center justify-between gap-3 bg-surface-container-lowest p-2 sm:p-3 rounded-xl border border-surface-container">
        <button type="button" aria-label={`0.1 ${unit} less`} disabled={kg === null} onClick={() => step(-1)} className={stepButton}>−0.1</button>
        <div className="flex items-baseline justify-center gap-1.5 min-w-0">
          <WeightInput aria-label={`Weight in ${unit}`} aria-invalid={problem !== null} placeholder="0.0" unit={unit} valueKg={kg} onChangeKg={change}
            className="w-28 min-w-0 text-center font-headline text-4xl font-bold bg-transparent text-primary focus:outline-none focus-visible:underline tracking-tight" />
          <span className="font-headline text-lg text-outline font-bold">{unit}</span>
        </div>
        <button type="button" aria-label={`0.1 ${unit} more`} disabled={kg === null} onClick={() => step(1)} className={stepButton}>+0.1</button>
      </div>
      <label className="flex items-center justify-between gap-3 bg-surface-container-high/60 px-4 py-3 rounded-xl border border-surface-container-highest cursor-pointer">
        <span>
          <span className="block text-sm font-semibold">Standard conditions</span>
          <span className="block text-xs text-outline">Morning, before eating and after the toilet</span>
        </span>
        <input type="checkbox" checked={fasted} onChange={(event) => setTypedFasted(event.target.checked)} className="w-5 h-5 accent-secondary-container cursor-pointer" />
      </label>
      {!entry && existing && (
        <p className="text-xs text-outline">{`You logged ${formatWeight(existing.weight_kg, unit)} on this day. Saving replaces it.`}</p>
      )}
      {problem && <Notice kind="error">{problem}</Notice>}
      {save.isError && <Notice kind="error">{`Not saved. ${errorMessage(save.error)}`}</Notice>}
      <button type="submit" disabled={save.isPending} className={`${mainButton} w-full`}>
        {save.isPending ? 'Saving…' : existing ? 'Update weigh-in' : 'Save weigh-in'}
      </button>
    </form>
  );
};
