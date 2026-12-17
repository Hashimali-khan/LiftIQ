import { z } from 'zod';
import type { Exercise } from '../types/workout';
import { EQUIPMENT, MOVEMENT_TYPES, MUSCLE_GROUPS, vocabLabel } from '../types/vocab';

export const exerciseSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters.').max(80, 'Use at most 80 characters.'),
  muscle_group: z.enum(MUSCLE_GROUPS, { error: 'Choose a muscle group.' }),
  equipment: z.enum(EQUIPMENT, { error: 'Choose the equipment.' }),
  movement_type: z.enum(MOVEMENT_TYPES, { error: 'Choose a movement type.' }),
  target_muscle: z.string().trim().max(60, 'Use at most 60 characters.'),
  description: z.string().trim().max(500, 'Use at most 500 characters.'),
});
export type ExerciseForm = z.infer<typeof exerciseSchema>;

/** True if every word appears in the name, muscle or equipment. */
export function matchesSearch(exercise: Exercise, search: string): boolean {
  const text = [
    exercise.name, exercise.target_muscle ?? '', vocabLabel(exercise.muscle_group), vocabLabel(exercise.equipment),
  ].join(' ').toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
