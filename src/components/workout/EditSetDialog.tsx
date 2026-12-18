import React, { useState } from 'react';
import { useDeleteSet, useLogSet } from '../../hooks/useWorkout';
import { errorMessage } from '../../lib/errors';
import { setProblem } from '../../lib/setRows';
import type { WeightUnit } from '../../lib/units';
import type { LoggedSet, SetValues } from '../../types/workout';
import { Field, inputClass, Notice, WeightInput, WithSuffix } from '../form';
import { mainButton, Modal, plainButton } from '../ui';

interface EditSetDialogProps {
  workoutId: string;
  exerciseRowId: string;
  exerciseName: string;
  set: LoggedSet;
  unit: WeightUnit;
  onClose: () => void;
}

/** Corrects or deletes a set of a finished workout. */
export const EditSetDialog: React.FC<EditSetDialogProps> = ({ workoutId, exerciseRowId, exerciseName, set, unit, onClose }) => {
  const save = useLogSet(workoutId);
  const remove = useDeleteSet(workoutId);
  const [values, setValues] = useState<{ [K in keyof SetValues]: SetValues[K] | null } & { is_warmup: boolean }>({
    weight_kg: set.weight_kg, reps: set.reps, rir: set.rir, is_warmup: set.is_warmup,
  });
  const [problem, setInvalid] = useState<string | null>(null);
  const busy = save.isPending || remove.isPending;
  const failure = save.error ?? remove.error;
  const whole = (text: string) => (text === '' ? null : Number(text));

  return (
    <Modal title={`Edit set: ${exerciseName}`} onClose={onClose} busy={busy}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const invalid = setProblem(values);
          setInvalid(invalid);
          if (invalid) return;
          remove.reset();
          save.mutate(
            { exerciseRowId, set: { ...(values as SetValues), id: set.id, set_number: set.set_number } },
            { onSuccess: onClose }
          );
        }}
      >
        <div className="grid grid-cols-3 gap-3">
          <Field label="Weight">
            {(props) => (
              <WithSuffix suffix={unit}>
                <WeightInput {...props} unit={unit} valueKg={values.weight_kg} className={`${inputClass} pr-9`}
                  onChangeKg={(weight_kg) => setValues((prev) => ({ ...prev, weight_kg }))} />
              </WithSuffix>
            )}
          </Field>
          <Field label="Reps">
            {(props) => (
              <input {...props} inputMode="numeric" value={values.reps ?? ''} className={inputClass}
                onChange={(event) => {
                  const text = event.target.value;
                  if (/^\d{0,3}$/.test(text)) setValues((prev) => ({ ...prev, reps: whole(text) }));
                }} />
            )}
          </Field>
          <Field label="RIR">
            {(props) => (
              <input {...props} inputMode="numeric" value={values.rir ?? ''} className={inputClass}
                onChange={(event) => {
                  const text = event.target.value;
                  if (/^\d{0,2}$/.test(text)) setValues((prev) => ({ ...prev, rir: whole(text) }));
                }} />
            )}
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={values.is_warmup} className="w-4 h-4 accent-primary-container"
            onChange={(event) => setValues((prev) => ({ ...prev, is_warmup: event.target.checked }))} />
          Warm-up (not counted in volume or PRs)
        </label>
        {(problem || failure) && <Notice kind="error">{problem ?? `Not changed. ${errorMessage(failure)}`}</Notice>}
        <p className="text-xs text-outline">PR marks on later sets are not recalculated.</p>
        <div className="flex justify-between gap-2">
          <button type="button" disabled={busy} className={`${plainButton} text-red-300`}
            onClick={() => { save.reset(); setInvalid(null); remove.mutate({ exerciseRowId, setId: set.id }, { onSuccess: onClose }); }}>
            {remove.isPending ? 'Deleting…' : 'Delete set'}
          </button>
          <button type="submit" disabled={busy} className={mainButton}>{save.isPending ? 'Saving…' : 'Save set'}</button>
        </div>
      </form>
    </Modal>
  );
};
