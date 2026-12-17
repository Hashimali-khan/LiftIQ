// Answers of /api/v1/coach. Weights are always kg, days are the user's local dates.
import type { MuscleGroup } from './vocab';

/** Who wrote a text: the AI, or the app's own rules when the AI is unavailable. */
export type NoteSource = 'ai' | 'rule';

/** The last finished workout with an exercise. */
export interface Lift {
  exercise_id: string;
  exercise_name: string;
  date: string;
  top_weight_kg: number;
  top_reps: number;
  working_sets: number;
  /** Null for bodyweight sets and for more than 12 reps. */
  best_e1rm_kg: number | null;
  /** Oldest first. */
  history: { date: string; e1rm_kg: number }[];
}

export interface Suggestion {
  lift: Lift;
  kind: 'add_weight' | 'add_reps' | 'repeat';
  weight_kg: number;
  reps: number;
  reason: string;
  reason_source: NoteSource;
}

export interface StrengthAlert {
  kind: 'strength';
  lift: Lift;
  start: string;
  end: string;
  sessions: number;
  start_e1rm_kg: number;
  best_e1rm_kg: number;
  advice: string;
  advice_source: NoteSource;
}

export interface WeightAlert {
  kind: 'weight';
  goal: 'fat_loss' | 'muscle_gain';
  start: string;
  end: string;
  start_ma_kg: number;
  end_ma_kg: number;
  change_kg: number;
  advice: string;
  advice_source: NoteSource;
}

export type PlateauAlert = StrengthAlert | WeightAlert;

export interface CoachReply {
  reply: string;
  recommendations: string[];
  lifts: Lift[];
}

export type ChatMessage =
  | { id: string; role: 'user'; content: string; at: string }
  | ({ id: string; role: 'assistant'; content: string; at: string } & Pick<CoachReply, 'recommendations' | 'lifts'>);

export interface PlannedDay {
  name: string;
  focus: string;
  exercises: {
    exercise_id: string;
    name: string;
    muscle_group: MuscleGroup;
    sets: number;
    reps_min: number;
    reps_max: number;
  }[];
}

export interface WeeklyPlan {
  summary: string;
  days: PlannedDay[];
}
