// Rows as Supabase returns them. Weights are always kg.
import type { Equipment, MovementType, MuscleGroup } from './vocab';

export interface Exercise {
  id: string;
  /** Null for presets, which nobody can edit. */
  user_id: string | null;
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  movement_type: MovementType;
  target_muscle: string | null;
  description: string | null;
  is_archived: boolean | null;
}

/** The values a set is made of. RIR = reps in reserve; optional for warm-ups. */
export interface SetValues {
  weight_kg: number;
  reps: number;
  rir: number | null;
  is_warmup: boolean;
}

/** A row in workout_sets. If one of these exists, the set is saved. */
export interface LoggedSet extends SetValues {
  id: string;
  set_number: number;
  is_pr_weight: boolean;
  is_pr_e1rm: boolean;
}

export interface WorkoutExercise {
  id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  notes: string | null;
  exercise: Pick<Exercise, 'name' | 'muscle_group' | 'equipment'>;
  sets: LoggedSet[];
}

export interface Workout {
  id: string;
  name: string;
  started_at: string;
  /** Null while the workout is in progress. */
  ended_at: string | null;
  exercises: WorkoutExercise[];
}

/** A set of the last finished workout that contains the exercise. */
export interface LastSet extends SetValues {
  started_at: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  exercises: {
    exercise_id: string;
    position: number;
    target_sets: number;
    exercise: Pick<Exercise, 'name' | 'muscle_group'>;
  }[];
}

/** A finished run of a template. */
export interface TemplateRun {
  template_id: string;
  started_at: string;
  ended_at: string;
}
