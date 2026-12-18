import { useCallback, useEffect, useState } from 'react';
import { blankDrafts, type DraftSet } from '../lib/setRows';
import { readStored, writeStored } from '../lib/storage';
import type { Workout } from '../types/workout';

interface Drafts {
  /** Set rows by workout_exercises id. A row stays here after it is ticked and is then hidden. */
  sets: Record<string, DraftSet[]>;
  /** Notes that differ from the saved ones. */
  notes: Record<string, string>;
}

const storageKey = (workoutId: string) => `liftiq:workout:${workoutId}`;

export const clearWorkoutDrafts = (workoutId: string) => writeStored(storageKey(workoutId), null);

/** Gives every exercise that has no rows yet its planned number of rows. */
function withPlannedRows(drafts: Drafts, workout: Workout): Drafts {
  const missing = workout.exercises.filter((exercise) => !drafts.sets[exercise.id]);
  if (missing.length === 0) return drafts;
  const added = missing.map((exercise) =>
    [exercise.id, blankDrafts(exercise.target_sets - exercise.sets.length, exercise.sets)] as const
  );
  return { ...drafts, sets: { ...drafts.sets, ...Object.fromEntries(added) } };
}

/** Everything typed but not saved yet. Kept in this browser, so a refresh loses nothing. */
export function useWorkoutDrafts(workout: Workout) {
  const key = storageKey(workout.id);
  const [stored, setStored] = useState<Drafts>(() => readStored<Drafts>(key) ?? { sets: {}, notes: {} });
  const drafts = withPlannedRows(stored, workout);
  if (drafts !== stored) setStored(drafts); // keeps the new rows' ids
  useEffect(() => writeStored(key, drafts), [key, drafts]);

  const setRows = useCallback((exerciseRowId: string, change: (rows: DraftSet[]) => DraftSet[]) => {
    setStored((prev) => ({ ...prev, sets: { ...prev.sets, [exerciseRowId]: change(prev.sets[exerciseRowId] ?? []) } }));
  }, []);

  /** null = same as the saved notes. */
  const setNotes = useCallback((exerciseRowId: string, text: string | null) => {
    setStored((prev) => {
      const { [exerciseRowId]: _old, ...others } = prev.notes;
      return { ...prev, notes: text === null ? others : { ...others, [exerciseRowId]: text } };
    });
  }, []);

  return { drafts, setRows, setNotes };
}
