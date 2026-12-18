import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useDeleteWorkout } from '../../hooks/useWorkout';
import { formatDay } from '../../lib/dates';
import { summarize } from '../../lib/workoutStats';
import type { LoggedSet, Workout, WorkoutExercise } from '../../types/workout';
import { cardClass, ConfirmDialog, Empty, Icon, iconButton, Modal, plainButton } from '../ui';
import { EditSetDialog } from './EditSetDialog';
import { SaveTemplateForm } from './SaveTemplateForm';
import { SetText } from './SetList';
import { WorkoutStats } from './WorkoutStats';

/** A finished workout. Every set can still be corrected or deleted. */
export const WorkoutDetail: React.FC<{ workout: Workout }> = ({ workout }) => {
  const navigate = useNavigate();
  const { unit } = useProfile();
  const deleteWorkout = useDeleteWorkout(workout.id);
  const [editing, setEditing] = useState<{ exercise: WorkoutExercise; set: LoggedSet } | null>(null);
  const [dialog, setDialog] = useState<'delete' | 'template' | null>(null);
  const summary = summarize(workout);
  const done = workout.exercises.filter((exercise) => exercise.sets.length > 0);

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <main className="px-4 max-w-lg md:max-w-2xl mx-auto space-y-4 pt-4 pb-16">
        <header className="flex items-start gap-2">
          <button type="button" aria-label="Back to history" onClick={() => navigate('/workouts/history')} className={iconButton}>
            <Icon name="arrow_back_ios_new" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-headline text-xl font-bold break-words">{workout.name}</h1>
            <p className="text-xs text-outline">{formatDay(workout.started_at)}</p>
          </div>
          <button type="button" aria-label="Delete workout" onClick={() => setDialog('delete')} className={iconButton}>
            <Icon name="delete" />
          </button>
        </header>

        <WorkoutStats summary={summary} unit={unit} />

        {done.length === 0 && <Empty>This workout has no logged sets.</Empty>}
        {done.map((exercise) => (
          <section key={exercise.id} className={`${cardClass} p-4 space-y-2`}>
            <h2 className="font-headline text-sm font-bold">{exercise.exercise.name}</h2>
            <ul className="divide-y divide-surface-container-high">
              {exercise.sets.map((set) => (
                <li key={set.id} className="flex items-center justify-between gap-2 py-1">
                  <SetText set={set} unit={unit} />
                  <button type="button" aria-label={`Edit ${exercise.exercise.name} set`} onClick={() => setEditing({ exercise, set })} className={iconButton}>
                    <Icon name="edit" />
                  </button>
                </li>
              ))}
            </ul>
            {exercise.notes && <p className="text-xs text-on-surface-variant whitespace-pre-line">{exercise.notes}</p>}
          </section>
        ))}
        {done.length > 0 && (
          <button type="button" onClick={() => setDialog('template')} className={plainButton}>
            <Icon name="bookmark_add" /> Save as template
          </button>
        )}
      </main>

      {editing && (
        <EditSetDialog workoutId={workout.id} exerciseRowId={editing.exercise.id} exerciseName={editing.exercise.exercise.name}
          set={editing.set} unit={unit} onClose={() => setEditing(null)} />
      )}
      {dialog === 'template' && (
        <Modal title="Save as template" onClose={() => setDialog(null)}><SaveTemplateForm workout={workout} /></Modal>
      )}
      {dialog === 'delete' && (
        <ConfirmDialog title="Delete this workout?" confirmLabel="Delete workout" onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deleteWorkout.mutateAsync();
            navigate('/workouts/history', { replace: true });
          }}>
          The workout and all its sets are deleted. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  );
};
