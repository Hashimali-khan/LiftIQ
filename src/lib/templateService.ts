import type { WorkoutTemplate } from '../types/workout';
import { unwrap } from './errors';
import { supabase } from './supabase';

export const MAX_TARGET_SETS = 20; // CHECK constraint on template_exercises

export interface TemplateInput {
  /** Made in the browser, so saving again after a lost answer cannot create a copy. */
  id: string;
  name: string;
  exercises: { exercise_id: string; target_sets: number }[];
}

export async function fetchTemplates(userId: string): Promise<WorkoutTemplate[]> {
  const rows = unwrap(await supabase
    .from('workout_templates')
    .select('id,name,exercises:template_exercises(exercise_id,position,target_sets,exercise:exercises(name,muscle_group))')
    .eq('user_id', userId)
    .order('created_at')
    .returns<WorkoutTemplate[]>());
  return rows.map((row) => ({ ...row, exercises: [...row.exercises].sort((a, b) => a.position - b.position) }));
}

/** Creates the template, or replaces it if the id exists. */
export async function saveTemplate({ id, name, exercises }: TemplateInput): Promise<void> {
  const { error } = await supabase.rpc('save_template', { p_id: id, p_name: name, p_exercises: exercises });
  if (error) throw error;
}

/** Past workouts started from the template are kept. */
export async function deleteTemplate(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('workout_templates').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}
