import React, { useState } from 'react';
import { useDeleteExercise } from '../../hooks/useExercises';
import { useProfile } from '../../hooks/useProfile';
import { useExerciseSessions } from '../../hooks/useWorkout';
import { formatDay } from '../../lib/dates';
import { vocabLabel } from '../../types/vocab';
import type { Exercise } from '../../types/workout';
import { SetList } from '../workout/SetList';
import { ConfirmDialog, LoadError, Loading, Modal, plainButton } from '../ui';
import { ExerciseFormDialog } from './ExerciseFormDialog';

interface ExerciseDrawerProps {
  exercise: Exercise;
  onChange: (exercise: Exercise) => void;
  onDeleted: (message: string) => void;
  onClose: () => void;
}

export const ExerciseDrawer: React.FC<ExerciseDrawerProps> = ({ exercise, onChange, onDeleted, onClose }) => {
  const { unit } = useProfile();
  const sessions = useExerciseSessions(exercise.id);
  const remove = useDeleteExercise();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);

  return (
    <Modal title={exercise.name} onClose={onClose}>
      <p className="text-xs text-outline">
        {[exercise.muscle_group, exercise.equipment, exercise.movement_type].map(vocabLabel).join(' · ')}
        {exercise.target_muscle && ` · Target: ${exercise.target_muscle}`}
      </p>
      <p className="text-sm text-on-surface-variant whitespace-pre-line">{exercise.description || 'No description.'}</p>

      <section className="space-y-2">
        <h3 className="font-headline text-sm font-bold">Your recent sets</h3>
        {sessions.isPending ? (
          <Loading />
        ) : !sessions.data ? (
          <LoadError what="your recent sets" error={sessions.error} onRetry={sessions.refetch} />
        ) : sessions.data.length === 0 ? (
          <p className="text-xs text-outline">You have not logged this exercise yet.</p>
        ) : (
          <ul className="space-y-2">
            {sessions.data.map((session) => (
              <li key={session.id} className="p-3 rounded-xl bg-surface-container-lowest border border-surface-container">
                <p className="text-xs text-outline mb-1">{`${formatDay(session.started_at)} · ${session.name}`}</p>
                <SetList sets={session.sets} unit={unit} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {exercise.user_id ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => setDialog('edit')} className={plainButton}>Edit</button>
          <button type="button" onClick={() => setDialog('delete')} className={`${plainButton} text-red-300`}>Delete</button>
        </div>
      ) : (
        <p className="text-xs text-outline">Library exercise. It cannot be edited.</p>
      )}

      {dialog === 'edit' && (
        <ExerciseFormDialog exercise={exercise} onClose={() => setDialog(null)}
          onDone={(saved) => { setDialog(null); onChange(saved); }} />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog title={`Delete “${exercise.name}”?`} confirmLabel="Delete" onClose={() => setDialog(null)}
          onConfirm={async () => {
            const result = await remove.mutateAsync(exercise.id);
            onDeleted(result === 'archived'
              ? `“${exercise.name}” was archived. It stays in the workouts and routines that use it.`
              : `“${exercise.name}” was deleted.`);
          }}>
          If you have used it in a workout or routine, it is archived instead: hidden here, but kept in your history.
        </ConfirmDialog>
      )}
    </Modal>
  );
};
