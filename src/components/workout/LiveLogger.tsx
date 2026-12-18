import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSuggestionsFor } from '../../hooks/useCoach';
import { useProfile } from '../../hooks/useProfile';
import { clearRestTimer, useRestTimer } from '../../hooks/useRestTimer';
import { useNow } from '../../hooks/useNow';
import {
  useAddExercise, useDeleteSet, useDeleteWorkout, useFinishWorkout, useIsSaving, useLogSet, useReorderExercises,
} from '../../hooks/useWorkout';
import { clearWorkoutDrafts, useWorkoutDrafts } from '../../hooks/useWorkoutDrafts';
import { formatClock } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import { setProblem, type SetRow } from '../../lib/setRows';
import { formatWeight } from '../../lib/units';
import { e1rmKg, summarize } from '../../lib/workoutStats';
import type { SetValues, Workout, WorkoutExercise } from '../../types/workout';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { Notice } from '../form';
import { cardClass, ConfirmDialog, Empty, Icon, iconButton, mainButton, Modal, plainButton, Stat } from '../ui';
import { ExerciseCard } from './ExerciseCard';
import { RestBar } from './RestBar';
import { formatSet } from './SetList';

interface Problem {
  text: string;
  exerciseRowId: string;
  /** Shown above the card too, in case the user has moved on to another exercise. */
  title: string | null;
}

const Elapsed: React.FC<{ since: string }> = ({ since }) => {
  const now = useNow();
  return <>{formatClock(Math.max(0, Math.floor((now - Date.parse(since)) / 1000)))}</>;
};

/** The workout in progress. Ticks, totals and PRs come only from sets the database has confirmed. */
export const LiveLogger: React.FC<{ workout: Workout; onFinished: () => void }> = ({ workout, onFinished }) => {
  const navigate = useNavigate();
  const { profile, unit } = useProfile();
  const { drafts, setRows, setNotes } = useWorkoutDrafts(workout);
  const restTimer = useRestTimer(workout.id);
  const logSet = useLogSet(workout.id);
  const deleteSet = useDeleteSet(workout.id);
  const addExercise = useAddExercise(workout);
  const reorder = useReorderExercises(workout.id);
  const finish = useFinishWorkout(workout.id);
  const deleteWorkout = useDeleteWorkout(workout.id);
  const busy = useIsSaving(workout.id);

  const { exercises } = workout;
  const suggestions = useSuggestionsFor(exercises.map((exercise) => exercise.exercise_id));
  const [currentId, setCurrentId] = useState(
    () => (exercises.find((exercise) => exercise.sets.length < exercise.target_sets) ?? exercises[0])?.id
  );
  const [savingSets, setSavingSets] = useState<ReadonlySet<string>>(new Set());
  const [problems, setProblems] = useState<Record<string, Problem | undefined>>({});
  const [pr, setPr] = useState<{ setId: string; text: string } | null>(null);
  const [dialog, setDialog] = useState<'add' | 'finish' | 'delete' | null>(null);

  const index = Math.max(0, exercises.findIndex((exercise) => exercise.id === currentId));
  const current: WorkoutExercise | undefined = exercises[index];
  const summary = summarize(workout);
  const loggedCount = exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const savedIds = new Set(exercises.flatMap((exercise) => exercise.sets.map((set) => set.id)));
  const unticked = exercises.reduce(
    (sum, exercise) => sum + (drafts.sets[exercise.id] ?? []).filter((row) => !savedIds.has(row.id)).length, 0
  );
  const unsavedNotes = exercises.filter((exercise) =>
    drafts.notes[exercise.id] !== undefined && drafts.notes[exercise.id].trim() !== (exercise.notes ?? '')
  ).length;

  const setProblemFor = (setId: string, problem: Problem | undefined) =>
    setProblems((prev) => ({ ...prev, [setId]: problem }));

  /** Runs one write for a set and shows its spinner and its error. */
  const saveSet = async (exercise: WorkoutExercise, row: SetRow, failed: string, write: () => Promise<void>) => {
    setProblemFor(row.id, undefined);
    setSavingSets((prev) => new Set(prev).add(row.id));
    try {
      await write();
    } catch (error) {
      setProblemFor(row.id, {
        text: `${failed} ${errorMessage(error)}`,
        exerciseRowId: exercise.id,
        title: `${exercise.exercise.name}, ${row.is_warmup ? 'warm-up' : `set ${row.label}`}`,
      });
    } finally {
      setSavingSets((prev) => new Set([...prev].filter((id) => id !== row.id)));
    }
  };

  const tick = (exercise: WorkoutExercise, row: SetRow) => {
    const invalid = setProblem(row);
    if (invalid) {
      setProblemFor(row.id, { text: invalid, exerciseRowId: exercise.id, title: null });
      return;
    }
    const values = {
      id: row.id, set_number: row.set_number, is_warmup: row.is_warmup,
      weight_kg: row.weight_kg, reps: row.reps, rir: row.rir,
    } as SetValues & { id: string; set_number: number }; // setProblem has ruled out null
    void saveSet(exercise, row, 'Not saved.', async () => {
      const saved = await logSet.mutateAsync({ exerciseRowId: exercise.id, set: values });
      restTimer.start(profile?.rest_seconds_default ?? 90);
      if (!saved.is_pr_weight && !saved.is_pr_e1rm) return;
      const e1rm = e1rmKg(saved.weight_kg, saved.reps);
      setPr({
        setId: saved.id,
        text: [
          `${exercise.exercise.name}: ${formatSet(saved, unit)}.`,
          saved.is_pr_weight ? 'Your heaviest weight so far.' : 'Your best estimated 1RM so far.',
          e1rm ? `Estimated 1RM ${formatWeight(e1rm, unit)}.` : '',
        ].join(' '),
      });
    });
  };

  const untick = (exercise: WorkoutExercise, row: SetRow) => {
    // The values stay in the row, ready to be corrected and ticked again.
    const { id, set_number, is_warmup, weight_kg, reps, rir } = row;
    setRows(exercise.id, (rows) => [
      ...rows.filter((draft) => draft.id !== id), { id, set_number, is_warmup, weight_kg, reps, rir },
    ]);
    void saveSet(exercise, row, 'Still saved: it could not be removed.', async () => {
      await deleteSet.mutateAsync({ exerciseRowId: exercise.id, setId: id });
      setPr((shown) => (shown?.setId === id ? null : shown));
    });
  };

  const move = (from: number, to: number) => {
    const ids = exercises.map((exercise) => exercise.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    reorder.mutate(ids);
  };

  const forget = () => {
    clearWorkoutDrafts(workout.id);
    clearRestTimer(workout.id);
  };

  const elsewhere = Object.entries(problems).filter(([, problem]) => problem?.title && problem.exerciseRowId !== current?.id);

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <header className="sticky top-0 z-30 pt-safe bg-surface/90 backdrop-blur-xl border-b border-surface-container">
        <div className="h-16 px-3 max-w-lg md:max-w-2xl mx-auto flex items-center gap-2">
          <button type="button" aria-label="Back to workouts" onClick={() => navigate('/workouts')} className={iconButton}>
            <Icon name="arrow_back_ios_new" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-headline text-[10px] text-primary-container uppercase font-bold tracking-wider">Workout in progress</p>
            <h1 className="font-headline text-base font-bold truncate">{workout.name}</h1>
          </div>
          <button type="button" aria-label="Delete workout" disabled={busy} onClick={() => setDialog('delete')} className={iconButton}>
            <Icon name="delete" />
          </button>
          <button type="button" disabled={busy} onClick={() => { finish.reset(); setDialog('finish'); }} className={mainButton}>Finish</button>
        </div>
      </header>

      <main className="px-3 sm:px-4 max-w-lg md:max-w-2xl mx-auto space-y-4 pt-4 pb-32">
        <dl className={`${cardClass} p-4 grid grid-cols-3 gap-3`}>
          <Stat label="Elapsed" value={<Elapsed since={workout.started_at} />} />
          <Stat label="Volume" value={formatWeight(summary.volumeKg, unit, 0)} />
          <Stat label="PRs" value={summary.prs} accent />
        </dl>

        {pr && (
          <aside role="status" className="flex items-center gap-3 rounded-2xl border border-primary-container/60 bg-primary-container/10 p-4">
            <Icon name="emoji_events" className="text-[24px] text-primary-container" />
            <div className="flex-1 min-w-0">
              <p className="font-headline text-xs font-bold text-primary-container uppercase tracking-wider">New personal record</p>
              <p className="text-sm">{pr.text}</p>
            </div>
            <button type="button" aria-label="Close" onClick={() => setPr(null)} className={iconButton}><Icon name="close" /></button>
          </aside>
        )}

        {elsewhere.map(([setId, problem]) => (
          <button key={setId} type="button" className="block w-full text-left cursor-pointer"
            onClick={() => setCurrentId(problem!.exerciseRowId)}>
            <Notice kind="error">{`${problem!.title}: ${problem!.text}`}</Notice>
          </button>
        ))}
        {suggestions.isError && <p className="text-xs text-outline">{`Suggestions are not available. ${errorMessage(suggestions.error)}`}</p>}
        {reorder.isError && <Notice kind="error">{`Order not changed. ${errorMessage(reorder.error)}`}</Notice>}

        <nav aria-label="Exercises in this workout" className="flex gap-2 overflow-x-auto no-scrollbar">
          {exercises.map((exercise, i) => {
            const done = (drafts.sets[exercise.id] ?? []).every((row) => savedIds.has(row.id)) && exercise.sets.length > 0;
            return (
              <button key={exercise.id} type="button" aria-current={i === index} onClick={() => setCurrentId(exercise.id)}
                className={`shrink-0 max-w-44 py-2 px-3.5 rounded-xl font-headline text-xs flex items-center gap-1.5 border cursor-pointer ${
                  i === index
                    ? 'bg-primary-container/20 text-primary-container border-primary-container/60 font-bold'
                    : 'bg-surface-container-low text-outline border-surface-container-high hover:text-on-surface'
                }`}>
                <span className="truncate">{`${i + 1}. ${exercise.exercise.name}`}</span>
                {done && <Icon name="check_circle" className="text-[14px] text-secondary" />}
              </button>
            );
          })}
          <button type="button" onClick={() => { addExercise.reset(); setDialog('add'); }} className={`${plainButton} shrink-0`}>
            <Icon name="add" /> Add exercise
          </button>
        </nav>

        {current ? (
          <ExerciseCard
            key={current.id}
            workoutId={workout.id}
            exercise={current}
            drafts={drafts.sets[current.id] ?? []}
            onDrafts={(change) => setRows(current.id, change)}
            notesDraft={drafts.notes[current.id]}
            onNotesDraft={(text) => setNotes(current.id, text)}
            saving={savingSets}
            problems={Object.fromEntries(Object.entries(problems).map(([id, problem]) => [id, problem?.text]))}
            onEdited={(setId) => setProblemFor(setId, undefined)}
            onTick={(row) => tick(current, row)}
            onUntick={(row) => untick(current, row)}
            onMoveEarlier={index > 0 ? () => move(index, index - 1) : undefined}
            onMoveLater={index < exercises.length - 1 ? () => move(index, index + 1) : undefined}
            busy={busy}
            suggestion={suggestions.data?.find(({ lift }) => lift.exercise_id === current.exercise_id)}
          />
        ) : (
          <Empty>Add your first exercise to start logging sets.</Empty>
        )}
      </main>

      <RestBar timer={restTimer} />

      {dialog === 'add' && (
        <ExercisePicker
          busy={addExercise.isPending}
          error={addExercise.error}
          onClose={() => setDialog(null)}
          onPick={(exercise) => addExercise.mutate(exercise.id, {
            onSuccess: (added) => { setCurrentId(added.id); setDialog(null); },
          })}
        />
      )}

      {dialog === 'finish' && (loggedCount === 0 ? (
        <Modal title="Nothing to save yet" onClose={() => setDialog(null)}>
          <p className="text-sm text-on-surface-variant">No set is ticked. Tick a set to log it, or delete this workout.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDialog('delete')} className={plainButton}>Delete workout</button>
            <button type="button" onClick={() => setDialog(null)} className={mainButton}>Keep going</button>
          </div>
        </Modal>
      ) : (
        <Modal title="Finish workout?" onClose={() => setDialog(null)} busy={finish.isPending}>
          <ul className="text-sm text-on-surface-variant space-y-1">
            <li>{`${loggedCount} logged ${loggedCount === 1 ? 'set' : 'sets'}.`}</li>
            {unticked > 0 && <li>{`${unticked} unticked ${unticked === 1 ? 'row' : 'rows'} will not be saved.`}</li>}
            {unsavedNotes > 0 && <li className="text-red-300">Some notes are not saved and will be lost.</li>}
          </ul>
          {finish.isError && <Notice kind="error">{`Not finished. ${errorMessage(finish.error)}`}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={finish.isPending} onClick={() => setDialog(null)} className={plainButton}>Keep going</button>
            <button type="button" disabled={busy} className={mainButton}
              onClick={() => void finish.mutateAsync().then(() => { forget(); onFinished(); }, () => undefined /* shown above */)}>
              {finish.isPending ? 'Finishing…' : 'Finish workout'}
            </button>
          </div>
        </Modal>
      ))}

      {dialog === 'delete' && (
        <ConfirmDialog title="Delete this workout?" confirmLabel="Delete workout" onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deleteWorkout.mutateAsync();
            forget();
            navigate('/workouts', { replace: true });
          }}>
          {loggedCount > 0
            ? `This deletes the workout and its ${loggedCount} logged ${loggedCount === 1 ? 'set' : 'sets'}. It cannot be undone.`
            : 'It has no logged sets.'}
        </ConfirmDialog>
      )}
    </div>
  );
};
