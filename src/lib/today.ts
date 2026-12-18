import type { Dashboard } from '../types/stats';

export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 4 && hour < 12) return 'Good morning';
  return hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** Says only what the logs show. There is no training schedule, so a missed day is never called missed. */
export function dayStatus({ session }: Pick<Dashboard, 'session'>): string {
  if (!session) return 'Rest day so far';
  return `${session.in_progress ? 'In progress' : 'Training day'} · ${session.name}`;
}

export interface Ring {
  /** Null when there is nothing to compare with yet. */
  percent: number | null;
  detail: string;
}

const percent = (part: number, whole: number) => Math.round((100 * part) / whole);

/** Share of the planned sets of today's or the open workout. */
export const sessionRing = ({ sets_done, sets_planned }: Pick<Dashboard, 'sets_done' | 'sets_planned'>): Ring =>
  sets_planned > 0
    ? { percent: percent(sets_done, sets_planned), detail: `${sets_done} of ${sets_planned} sets` }
    : { percent: 0, detail: 'No sets yet' };

/** Today's volume against the average of the last 4 workouts, capped at 100%. */
export const tonnageRing = ({ volume_today_kg, usual_volume_kg }: Pick<Dashboard, 'volume_today_kg' | 'usual_volume_kg'>): Ring =>
  usual_volume_kg
    ? { percent: Math.min(100, percent(volume_today_kg, usual_volume_kg)), detail: 'of your usual volume' }
    : { percent: null, detail: 'No earlier workouts' };

export const fuelRing = (eaten: number, target: number | null): Ring =>
  target ? { percent: percent(eaten, target), detail: 'of your calories' } : { percent: null, detail: 'No plan yet' };

/** A common rule of thumb, in steps of 100 ml. Null without a weigh-in. */
export const WATER_ML_PER_KG = 35;
export const waterGuideMl = (weightKg: number | null): number | null =>
  weightKg === null ? null : Math.round((weightKg * WATER_ML_PER_KG) / 100) * 100;
