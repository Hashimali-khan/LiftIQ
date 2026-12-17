// Every function either resolves with what the database confirmed or throws.
import type { LastSet, LoggedSet, SetValues, TemplateRun, Workout, WorkoutExercise } from '../types/workout';
import { unwrap } from './errors';
import { supabase } from './supabase';

const SET_COLUMNS = 'id,set_number,weight_kg,reps,rir,is_warmup,is_pr_weight,is_pr_e1rm';
const EXERCISE_COLUMNS = `id,exercise_id,position,target_sets,notes,exercise:exercises(name,muscle_group,equipment),sets:workout_sets(${SET_COLUMNS})`;
const WORKOUT_COLUMNS = `id,name,started_at,ended_at,exercises:workout_exercises(${EXERCISE_COLUMNS})`;

const bySetNumber = (a: LoggedSet, b: LoggedSet) => a.set_number - b.set_number;

function sorted(workout: Workout): Workout {
  return {
    ...workout,
    exercises: workout.exercises
      .map((exercise) => ({ ...exercise, sets: [...exercise.sets].sort(bySetNumber) }))
      .sort((a, b) => a.position - b.position),
  };
}

// Sessions ------------------------------------------------------------------------

export async function fetchWorkout(userId: string, id: string): Promise<Workout | null> {
  const { data, error } = await supabase
    .from('workout_sessions').select(WORKOUT_COLUMNS)
    .eq('user_id', userId).eq('id', id)
    .maybeSingle<Workout>();
  if (error) throw error;
  return data && sorted(data);
}

export async function fetchActiveWorkout(userId: string): Promise<Workout | null> {
  const { data, error } = await supabase
    .from('workout_sessions').select(WORKOUT_COLUMNS)
    .eq('user_id', userId).is('ended_at', null)
    .maybeSingle<Workout>();
  if (error) throw error;
  return data && sorted(data);
}

export interface HistoryPage {
  workouts: Workout[];
  /** Offset of the next page, or null on the last one. */
  next: number | null;
}

/** Finished workouts, newest first. */
export async function fetchHistory(userId: string, offset: number, pageSize: number): Promise<HistoryPage> {
  const rows = unwrap(await supabase
    .from('workout_sessions').select(WORKOUT_COLUMNS)
    .eq('user_id', userId).not('ended_at', 'is', null)
    .order('started_at', { ascending: false }).order('id')
    .range(offset, offset + pageSize) // one extra row tells whether there is a next page
    .returns<Workout[]>());
  return {
    workouts: rows.slice(0, pageSize).map(sorted),
    next: rows.length > pageSize ? offset + pageSize : null,
  };
}

/** Resolves with the new session's id. Fails with code 23505 if a workout is already in progress. */
export async function startWorkout(name: string, templateId: string | null): Promise<string> {
  return unwrap(await supabase.rpc('start_workout', { p_name: name, p_template_id: templateId })) as string;
}

/** Resolves with the end time set by the database. */
export async function finishWorkout(id: string): Promise<string> {
  return unwrap(await supabase.rpc('finish_workout', { p_session_id: id })) as string;
}

/** Deletes the workout with its exercises and sets. */
export async function deleteWorkout(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('workout_sessions').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

// Exercises in a session ----------------------------------------------------------

export async function addWorkoutExercise(
  userId: string, workoutId: string, exerciseId: string, position: number
): Promise<WorkoutExercise> {
  return unwrap(await supabase
    .from('workout_exercises')
    .insert({ user_id: userId, session_id: workoutId, exercise_id: exerciseId, position })
    .select(EXERCISE_COLUMNS)
    .single<WorkoutExercise>());
}

export async function removeWorkoutExercise(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('workout_exercises').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

export async function reorderWorkoutExercises(workoutId: string, ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('reorder_workout_exercises', { p_session_id: workoutId, p_ids: ids });
  if (error) throw error;
}

export async function saveExerciseNotes(userId: string, id: string, notes: string): Promise<string | null> {
  const row = unwrap(await supabase
    .from('workout_exercises').update({ notes: notes.trim() || null })
    .eq('user_id', userId).eq('id', id)
    .select('notes')
    .single<{ notes: string | null }>()); // fails if no row was updated
  return row.notes;
}

// Sets ------------------------------------------------------------------------------

interface SetResult {
  id: string;
  e1rm: number;
  is_pr_weight: boolean;
  is_pr_e1rm: boolean;
}

/** Saves a set, or corrects it if the id exists. The database decides about PRs. */
export async function logSet(
  userId: string, workoutExerciseId: string, set: SetValues & { id: string; set_number: number }
): Promise<LoggedSet> {
  const result = unwrap(await supabase.rpc('log_workout_set', {
    p_id: set.id,
    p_workout_exercise_id: workoutExerciseId,
    p_user_id: userId,
    p_set_number: set.set_number,
    p_weight_kg: set.weight_kg,
    p_reps: set.reps,
    p_rir: set.rir,
    p_is_warmup: set.is_warmup,
  })) as SetResult;
  if (result.id !== set.id) throw new Error('The set could not be confirmed. Please try again.');
  return { ...set, is_pr_weight: result.is_pr_weight, is_pr_e1rm: result.is_pr_e1rm };
}

/** PR flags already stored on later sets are not recalculated. */
export async function deleteSet(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('workout_sets').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

/** The sets of the last finished workout that contains the exercise. Empty if there is none. */
export async function fetchLastSets(exerciseId: string): Promise<LastSet[]> {
  return unwrap(await supabase.rpc('last_exercise_sets', { p_exercise_ids: [exerciseId] })) as LastSet[];
}

export interface ExerciseSession {
  id: string;
  name: string;
  started_at: string;
  sets: LoggedSet[];
}

/** The last few workouts in which the exercise has sets, newest first. */
export async function fetchExerciseSessions(userId: string, exerciseId: string): Promise<ExerciseSession[]> {
  const rows = unwrap(await supabase
    .from('workout_sessions')
    .select(`id,name,started_at,workout_exercises!inner(workout_sets!inner(${SET_COLUMNS}))`)
    .eq('user_id', userId).eq('workout_exercises.exercise_id', exerciseId)
    .order('started_at', { ascending: false })
    .limit(5)
    .returns<(Omit<ExerciseSession, 'sets'> & { workout_exercises: { workout_sets: LoggedSet[] }[] })[]>());
  return rows.map(({ workout_exercises, ...session }) => ({
    ...session,
    sets: workout_exercises.flatMap((exercise) => [...exercise.workout_sets].sort(bySetNumber)),
  }));
}

// Runs of templates -----------------------------------------------------------------

export async function fetchTemplateRuns(userId: string): Promise<TemplateRun[]> {
  return unwrap(await supabase
    .from('workout_sessions').select('template_id,started_at,ended_at')
    .eq('user_id', userId).not('template_id', 'is', null).not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(200)
    .returns<TemplateRun[]>());
}
