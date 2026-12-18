// Exercise vocabulary. Mirrors the CHECK constraints in migration 02 and
// backend/app/schemas/vocab.py. Keep all three in sync.

export const MUSCLE_GROUPS = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
  'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const MOVEMENT_TYPES = [
  'push', 'pull', 'squat', 'hinge', 'lunge', 'isolation', 'core', 'carry',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** 'full_body' -> 'Full body' */
export function vocabLabel(value: string): string {
  const words = value.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
