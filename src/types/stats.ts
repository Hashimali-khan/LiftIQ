// Numbers calculated by the backend. Weights are always kg, days are the user's local dates.
import type { MuscleGroup } from './vocab';

export const RANGES = ['1w', '1m', '3m', '1y', 'all'] as const;
export type RangeKey = (typeof RANGES)[number];

export interface WeighIn {
  measured_on: string;
  weight_kg: number;
}

/** A row in weight_entries. */
export interface WeightEntry extends WeighIn {
  id: string;
  note: string | null;
}

/** GET /weights/trend */
export interface WeightTrend {
  points: { date: string; weight_kg: number; ma7_kg: number }[];
  first: WeighIn | null;
  latest: WeighIn | null;
  change_kg: number | null;
  goal_weight_kg: number | null;
  goal_progress_percent: number | null;
  rate: { kg_per_week: number; start: string; end: string } | null;
}

export interface MuscleVolume {
  muscle_group: MuscleGroup;
  volume_kg: number;
  working_sets: number;
}

/** GET /reports/dashboard */
export interface Dashboard {
  today: string;
  streak_days: number;
  logged_today: boolean;
  /** In progress, or done today. */
  session: { id: string; name: string; in_progress: boolean } | null;
  sets_done: number;
  sets_planned: number;
  volume_today_kg: number;
  /** Average of the last 4 workouts before today. */
  usual_volume_kg: number | null;
  last_session: { id: string; name: string; started_at: string; minutes: number } | null;
  latest_weight: (WeighIn & { change_kg: number | null }) | null;
  week: {
    start: string;
    sessions: number;
    working_sets: number;
    volume_kg: number;
    previous_volume_kg: number;
    muscles: MuscleVolume[];
  };
}

export interface TrainedExercise {
  id: string;
  name: string;
  sessions: number;
}

/** GET /analytics/exercise/{id} */
export interface ExerciseTrend {
  id: string;
  name: string;
  sessions: {
    session_id: string;
    date: string;
    /** Null if every set had more than 12 reps. */
    best_e1rm_kg: number | null;
    top_weight_kg: number;
    top_reps: number;
  }[];
}

export interface MuscleVolumes {
  start: string | null;
  end: string;
  total_kg: number;
  muscles: MuscleVolume[];
}

export interface WeekVolume {
  start: string;
  end: string;
  sessions: number;
  working_sets: number;
  volume_kg: number;
}

export interface Totals {
  start: string;
  end: string;
  sessions: number;
  working_sets: number;
  volume_kg: number;
  prs: number;
  logged_food_days: number;
  avg_calories: number | null;
  avg_protein_g: number | null;
  avg_target_calories: number | null;
  adherence_percent: number | null;
  weigh_ins: number;
  weight_start_kg: number | null;
  weight_end_kg: number | null;
  weight_change_kg: number | null;
  weight_avg_kg: number | null;
  best_streak_days: number;
}

export type Period = 'week' | 'month';

export interface ReportSummary {
  summary: string;
  wins: string[];
  focus_areas: string[];
}

/** GET /reports/weekly and /reports/monthly */
export interface Report {
  id: string | null;
  period: Period;
  start: string;
  end: string;
  complete: boolean;
  metrics: {
    current: Totals;
    previous: Totals;
    volume_change_percent: number | null;
    /** The days of a week, or the weeks of a month. */
    parts: Totals[];
    muscles: MuscleVolume[];
  };
  /** Written by the AI for finished periods. Null until then. */
  ai_summary: ReportSummary | null;
}
