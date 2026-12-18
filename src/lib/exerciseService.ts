import type { Exercise } from '../types/workout';
import { errorCode, unwrap } from './errors';
import type { ExerciseForm } from './exerciseSchema';
import { supabase } from './supabase';

const COLUMNS = 'id,user_id,name,muscle_group,equipment,movement_type,target_muscle,description,is_archived';

/** The name is taken. `existing` is the preset or custom exercise that has it. */
export class DuplicateExerciseError extends Error {
  readonly existing: Exercise;

  constructor(existing: Exercise) {
    super(`“${existing.name}” already exists.`);
    this.name = 'DuplicateExerciseError';
    this.existing = existing;
  }
}

/** Presets and the user's own exercises (RLS hides everyone else's), without archived ones. */
export async function fetchExercises(): Promise<Exercise[]> {
  return unwrap(await supabase
    .from('exercises').select(COLUMNS)
    .not('is_archived', 'is', true)
    .order('name')
    .returns<Exercise[]>());
}

async function findByName(name: string): Promise<Exercise | undefined> {
  // '_' matches any character, so names with LIKE wildcards are still found. The exact check follows.
  const rows = unwrap(await supabase
    .from('exercises').select(COLUMNS)
    .ilike('name', name.replace(/[\\%*]/g, '_'))
    .returns<Exercise[]>());
  return rows.find((row) => row.name.toLowerCase() === name.toLowerCase());
}

/** Creates an exercise, or updates `id`. Throws DuplicateExerciseError if the name is taken. */
export async function saveExercise(userId: string, values: ExerciseForm, id?: string): Promise<Exercise> {
  const row = { ...values, target_muscle: values.target_muscle || null, description: values.description || null };
  const table = supabase.from('exercises');
  const { data, error } = await (id
    ? table.update(row).eq('user_id', userId).eq('id', id)
    : table.insert({ ...row, user_id: userId })
  ).select(COLUMNS).single<Exercise>();
  if (errorCode(error) === '23505') {
    const existing = await findByName(values.name);
    throw existing ? new DuplicateExerciseError(existing) : new Error('An exercise with this name already exists.');
  }
  if (error) throw error;
  return data!;
}

/** Deletes an unused exercise. One that is used in a workout or template is archived instead. */
export async function deleteExercise(userId: string, id: string): Promise<'deleted' | 'archived'> {
  const { error } = await supabase.from('exercises').delete().eq('user_id', userId).eq('id', id);
  if (!error) return 'deleted';
  // The foreign keys are ON DELETE RESTRICT. Postgres 18 reports 23001, older versions 23503.
  if (!['23503', '23001'].includes(errorCode(error) ?? '')) throw error;
  await setArchived(userId, id, true);
  return 'archived';
}

export async function setArchived(userId: string, id: string, archived: boolean): Promise<Exercise> {
  return unwrap(await supabase
    .from('exercises').update({ is_archived: archived })
    .eq('user_id', userId).eq('id', id)
    .select(COLUMNS)
    .single<Exercise>());
}

// Favourites ------------------------------------------------------------------------

export async function fetchFavourites(userId: string): Promise<string[]> {
  const rows = unwrap(await supabase
    .from('favorite_exercises').select('exercise_id').eq('user_id', userId)
    .returns<{ exercise_id: string }[]>());
  return rows.map((row) => row.exercise_id);
}

export async function setFavourite(userId: string, exerciseId: string, favourite: boolean): Promise<void> {
  const table = supabase.from('favorite_exercises');
  const { error } = favourite
    ? await table.upsert({ user_id: userId, exercise_id: exerciseId }, { onConflict: 'user_id,exercise_id', ignoreDuplicates: true })
    : await table.delete().eq('user_id', userId).eq('exercise_id', exerciseId);
  if (error) throw error;
}
