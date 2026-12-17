import React, { useState } from 'react';
import { useSaveTemplate } from '../../hooks/useTemplates';
import { errorMessage } from '../../lib/errors';
import { MAX_TARGET_SETS } from '../../lib/templateService';
import type { Workout } from '../../types/workout';
import { Field, inputClass, Notice } from '../form';
import { plainButton } from '../ui';

/** Saves the exercises that were done, with their number of working sets. Weights are not copied. */
export const SaveTemplateForm: React.FC<{ workout: Workout }> = ({ workout }) => {
  const save = useSaveTemplate();
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(workout.name);

  if (save.isSuccess) return <Notice kind="success">{`Routine “${name.trim()}” saved.`}</Notice>;
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({
          id,
          name: name.trim(),
          exercises: workout.exercises
            .filter((exercise) => exercise.sets.length > 0)
            .map((exercise) => {
              const working = exercise.sets.filter((set) => !set.is_warmup).length;
              return { exercise_id: exercise.exercise_id, target_sets: Math.min(MAX_TARGET_SETS, Math.max(1, working)) };
            }),
        });
      }}
    >
      <Field label="Save as template">
        {(props) => (
          <div className="flex gap-2">
            <input {...props} required maxLength={100} value={name} disabled={save.isPending}
              onChange={(event) => setName(event.target.value)} className={inputClass} />
            <button type="submit" disabled={save.isPending || name.trim() === ''} className={`${plainButton} shrink-0`}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        )}
      </Field>
      {save.isError && <Notice kind="error">{`Template not saved. ${errorMessage(save.error)}`}</Notice>}
    </form>
  );
};
