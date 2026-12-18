import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useRestoreExercise, useSaveExercise } from '../../hooks/useExercises';
import { errorMessage } from '../../lib/errors';
import { exerciseSchema, type ExerciseForm } from '../../lib/exerciseSchema';
import { DuplicateExerciseError } from '../../lib/exerciseService';
import { EQUIPMENT, MOVEMENT_TYPES, MUSCLE_GROUPS, vocabLabel } from '../../types/vocab';
import type { Exercise } from '../../types/workout';
import { Field, inputClass, Notice } from '../form';
import { mainButton, Modal, plainButton } from '../ui';

interface ExerciseFormDialogProps {
  /** Edit this custom exercise. Without it, a new one is created. */
  exercise?: Exercise;
  initialName?: string;
  onClose: () => void;
  /** Called with the saved exercise, or with the existing one the user chose instead. */
  onDone: (exercise: Exercise) => void;
}

const SELECTS = [
  { name: 'muscle_group', label: 'Muscle group', options: MUSCLE_GROUPS },
  { name: 'equipment', label: 'Equipment', options: EQUIPMENT },
  { name: 'movement_type', label: 'Movement type', options: MOVEMENT_TYPES },
] as const;

export const ExerciseFormDialog: React.FC<ExerciseFormDialogProps> = ({ exercise, initialName = '', onClose, onDone }) => {
  const save = useSaveExercise();
  const restore = useRestoreExercise();
  const [duplicate, setDuplicate] = useState<Exercise | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<ExerciseForm>({
    resolver: zodResolver(exerciseSchema),
    defaultValues: {
      name: exercise?.name ?? initialName,
      muscle_group: exercise?.muscle_group,
      equipment: exercise?.equipment,
      movement_type: exercise?.movement_type,
      target_muscle: exercise?.target_muscle ?? '',
      description: exercise?.description ?? '',
    },
  });
  const busy = save.isPending || restore.isPending;

  const onSubmit = handleSubmit((values) => {
    setDuplicate(null);
    save.mutate({ id: exercise?.id, values }, {
      onSuccess: onDone,
      onError: (error) => setDuplicate(error instanceof DuplicateExerciseError ? error.existing : null),
    });
  });

  return (
    <Modal title={exercise ? 'Edit exercise' : 'New exercise'} onClose={onClose} busy={busy}>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <Field label="Name" error={errors.name?.message}>
          {(props) => <input {...props} {...register('name')} autoComplete="off" className={inputClass} />}
        </Field>
        <div className="grid sm:grid-cols-3 gap-3">
          {SELECTS.map(({ name, label, options }) => (
            <Field key={name} label={label} error={errors[name]?.message}>
              {(props) => (
                <select {...props} {...register(name)} className={inputClass}>
                  <option value="">Choose…</option>
                  {options.map((option) => <option key={option} value={option}>{vocabLabel(option)}</option>)}
                </select>
              )}
            </Field>
          ))}
        </div>
        <Field label="Target muscle (optional)" error={errors.target_muscle?.message}>
          {(props) => <input {...props} {...register('target_muscle')} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Description (optional)" error={errors.description?.message}>
          {(props) => <textarea {...props} {...register('description')} rows={3} className={inputClass} />}
        </Field>

        {duplicate ? (
          <div className="space-y-2">
            <Notice kind="error">
              {`“${duplicate.name}” already exists${duplicate.user_id ? ' in your exercises' : ' in the library'}${duplicate.is_archived ? ' (archived)' : ''}.`}
            </Notice>
            <button type="button" disabled={busy} className={plainButton}
              onClick={() => (duplicate.is_archived
                ? restore.mutate(duplicate.id, { onSuccess: onDone })
                : onDone(duplicate))}>
              {duplicate.is_archived ? 'Restore and use it' : 'Use the existing one'}
            </button>
            {restore.isError && <Notice kind="error">{errorMessage(restore.error)}</Notice>}
          </div>
        ) : (
          save.isError && <Notice kind="error">{`Not saved. ${errorMessage(save.error)}`}</Notice>
        )}

        <button type="submit" disabled={busy} className={`${mainButton} w-full`}>
          {save.isPending ? 'Saving…' : exercise ? 'Save changes' : 'Create exercise'}
        </button>
      </form>
    </Modal>
  );
};
