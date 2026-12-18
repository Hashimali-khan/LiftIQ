import React, { useState } from 'react';
import { useProfile } from '../../hooks/useProfile';
import { useLastSets, useRemoveExercise } from '../../hooks/useWorkout';
import { formatTarget } from '../../lib/coach';
import { formatDay } from '../../lib/dates';
import { blankDrafts, buildRows, type DraftSet, type SetRow } from '../../lib/setRows';
import type { Suggestion } from '../../types/coach';
import { vocabLabel } from '../../types/vocab';
import type { WorkoutExercise } from '../../types/workout';
import { cardClass, ConfirmDialog, Icon, iconButton, LoadError, plainButton } from '../ui';
import { NotesField } from './NotesField';
import { formatSet } from './SetList';
import { SET_GRID, SetRowView } from './SetRowView';

interface ExerciseCardProps {
  workoutId: string;
  exercise: WorkoutExercise;
  drafts: DraftSet[];
  onDrafts: (change: (rows: DraftSet[]) => DraftSet[]) => void;
  notesDraft: string | undefined;
  onNotesDraft: (text: string | null) => void;
  /** By set id. */
  saving: ReadonlySet<string>;
  problems: Readonly<Record<string, string | undefined>>;
  onEdited: (setId: string) => void;
  onTick: (row: SetRow) => void;
  onUntick: (row: SetRow) => void;
  /** Undefined at the ends of the list. */
  onMoveEarlier?: () => void;
  onMoveLater?: () => void;
  busy: boolean;
  /** Undefined if there is no earlier workout to base it on, or it could not be loaded. */
  suggestion?: Suggestion;
}

export const ExerciseCard: React.FC<ExerciseCardProps> = ({
  workoutId, exercise, drafts, onDrafts, notesDraft, onNotesDraft, saving, problems, onEdited, onTick, onUntick,
  onMoveEarlier, onMoveLater, busy, suggestion,
}) => {
  const { unit } = useProfile();
  const last = useLastSets(exercise.exercise_id);
  const remove = useRemoveExercise(workoutId);
  const [confirming, setConfirming] = useState(false);

  const rows = buildRows(exercise.sets, drafts, last.data ?? [], exercise.exercise.equipment === 'bodyweight');
  const lastWorking = (last.data ?? []).filter((set) => !set.is_warmup);

  return (
    <article className={`${cardClass} p-3 sm:p-5 space-y-4`}>
      <header className="flex items-start gap-1">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-headline text-outline">
            <span className="font-bold text-primary-container uppercase tracking-wider">{vocabLabel(exercise.exercise.muscle_group)}</span>
            {` · ${exercise.sets.length} of ${rows.length} sets logged`}
          </p>
          <h2 className="font-headline text-lg font-bold">{exercise.exercise.name}</h2>
        </div>
        <button type="button" aria-label="Move earlier" disabled={!onMoveEarlier || busy} onClick={onMoveEarlier} className={iconButton}>
          <Icon name="arrow_back" />
        </button>
        <button type="button" aria-label="Move later" disabled={!onMoveLater || busy} onClick={onMoveLater} className={iconButton}>
          <Icon name="arrow_forward" />
        </button>
        <button type="button" aria-label="Remove exercise" disabled={busy} onClick={() => setConfirming(true)} className={iconButton}>
          <Icon name="delete" />
        </button>
      </header>

      {last.isPending ? (
        <p role="status" className="text-xs text-outline">Loading your last sets…</p>
      ) : !last.data ? (
        <LoadError what="your last sets" error={last.error} onRetry={last.refetch} />
      ) : lastWorking.length > 0 ? (
        <p className="text-xs text-on-surface-variant">
          <span className="font-bold">Last time: </span>
          {lastWorking.map((set) => formatSet(set, unit)).join(', ')}
          <span className="text-outline">{` (${formatDay(lastWorking[0].started_at)})`}</span>
        </p>
      ) : (
        <p className="text-xs text-outline">No earlier sets of this exercise.</p>
      )}

      {suggestion && (
        <div className="rounded-xl bg-secondary/10 border border-secondary/30 px-3 py-2">
          <p className="text-sm font-bold text-secondary">{`Suggested: ${formatTarget(suggestion, unit)}`}</p>
          <p className="text-xs text-on-surface-variant break-words">{suggestion.reason}</p>
        </div>
      )}

      <div>
        <div aria-hidden className={`${SET_GRID} px-1.5 pb-1 text-center text-[10px] font-headline uppercase text-outline`}>
          <span>Set</span><span>Last</span><span>{unit}</span><span>Reps</span><span>RIR</span><span>Done</span><span />
        </div>
        <ul className="space-y-1.5">
          {rows.map((row) => (
            <SetRowView
              key={row.id}
              row={row}
              unit={unit}
              saving={saving.has(row.id)}
              problem={problems[row.id]}
              onEdit={(changes) => {
                onEdited(row.id);
                onDrafts((all) => all.map((draft) => (draft.id === row.id ? { ...draft, ...changes } : draft)));
              }}
              onTick={() => onTick(row)}
              onUntick={() => onUntick(row)}
              onRemove={() => onDrafts((all) => all.filter((draft) => draft.id !== row.id))}
            />
          ))}
        </ul>
        <p className="pt-2 text-[11px] text-outline">Tap a set number to mark a warm-up. Untick a set to change it.</p>
      </div>

      <button type="button" className={plainButton} onClick={() => onDrafts((all) => [...all, ...blankDrafts(1, rows)])}>
        <Icon name="add" /> Add set
      </button>

      <NotesField workoutId={workoutId} exerciseRowId={exercise.id} saved={exercise.notes} draft={notesDraft} onDraft={onNotesDraft} />

      {confirming && (
        <ConfirmDialog title={`Remove ${exercise.exercise.name}?`} confirmLabel="Remove" onClose={() => setConfirming(false)}
          onConfirm={() => remove.mutateAsync(exercise.id)}>
          {exercise.sets.length > 0
            ? `This deletes ${exercise.sets.length} logged ${exercise.sets.length === 1 ? 'set' : 'sets'} from this workout.`
            : 'No sets are logged for it yet.'}
        </ConfirmDialog>
      )}
    </article>
  );
};
