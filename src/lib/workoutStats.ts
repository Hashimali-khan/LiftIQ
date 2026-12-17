// Workout numbers. backend/app/services/workout_stats.py and the log_workout_set
// function use the same formulas.
import type { LoggedSet, SetValues, TemplateRun, WorkoutExercise } from '../types/workout';

/** Sum of weight × reps over working sets. */
export function volumeKg(sets: SetValues[]): number {
  const total = sets.reduce((sum, set) => (set.is_warmup ? sum : sum + set.weight_kg * set.reps), 0);
  return Math.round(total * 100) / 100;
}

/** Epley estimated one-rep max. Null outside 1–12 reps, where the estimate is too unreliable to show. */
export function e1rmKg(weightKg: number, reps: number): number | null {
  if (reps < 1 || reps > 12) return null;
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100;
}

export const isPr = (set: LoggedSet) => set.is_pr_weight || set.is_pr_e1rm;

export interface WorkoutSummary {
  /** Null while the workout is in progress. */
  minutes: number | null;
  volumeKg: number;
  workingSets: number;
  /** Exercises with at least one logged set. */
  exercises: number;
  prs: number;
}

export function summarize(workout: {
  started_at: string;
  ended_at: string | null;
  exercises: Pick<WorkoutExercise, 'sets'>[];
}): WorkoutSummary {
  const sets = workout.exercises.flatMap((exercise) => exercise.sets);
  return {
    minutes: workout.ended_at === null ? null : minutesBetween(workout.started_at, workout.ended_at),
    volumeKg: volumeKg(sets),
    workingSets: sets.filter((set) => !set.is_warmup).length,
    exercises: workout.exercises.filter((exercise) => exercise.sets.length > 0).length,
    prs: sets.filter(isPr).length,
  };
}

const minutesBetween = (start: string, end: string) =>
  Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 60_000));

/** Average length of the template's last 5 runs. Null if it was never finished. `runs` is newest first. */
export function typicalMinutes(templateId: string, runs: TemplateRun[]): number | null {
  const recent = runs.filter((run) => run.template_id === templateId).slice(0, 5);
  if (recent.length === 0) return null;
  return Math.round(recent.reduce((sum, run) => sum + minutesBetween(run.started_at, run.ended_at), 0) / recent.length);
}

/** The template to do next: the first one never done, otherwise the one done longest ago. */
export function nextTemplate<T extends { id: string }>(templates: T[], runs: TemplateRun[]): T | undefined {
  const lastRun = (template: T) => runs.find((run) => run.template_id === template.id)?.started_at ?? '';
  return templates.reduce<T | undefined>(
    (best, template) => (best === undefined || lastRun(template) < lastRun(best) ? template : best),
    undefined
  );
}
