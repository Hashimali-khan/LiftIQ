import type { WeightTrend } from '../types/stats';
import { formatShortDay } from './dates';
import type { Goal } from './profileSchema';
import { formatWeight, type WeightUnit } from './units';

// Same limits as the CHECK constraint on weight_entries.
export const MIN_WEIGHT_KG = 20;
export const MAX_WEIGHT_KG = 400;

/** Why a weigh-in cannot be saved, or null. */
export function weighInProblem(day: string, weightKg: number | null, today: string, unit: WeightUnit): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Choose a date.';
  if (day > today) return 'This date is in the future.';
  if (weightKg === null || weightKg < MIN_WEIGHT_KG || weightKg > MAX_WEIGHT_KG) {
    return `Enter a weight between ${formatWeight(MIN_WEIGHT_KG, unit)} and ${formatWeight(MAX_WEIGHT_KG, unit)}.`;
  }
  return null;
}

/** What the 7-day average says about the trend, next to the pace of the user's plan. */
export function weightFeedback(
  trend: Pick<WeightTrend, 'latest' | 'rate'>, goal: Goal | null, paceKg: number | null, unit: WeightUnit
): string {
  if (!trend.latest) return 'Log your first weigh-in to start your trend.';
  if (!trend.rate) return 'Keep weighing in. A rate per week needs weigh-ins that are at least 7 days apart.';

  const { kg_per_week: rate, start, end } = trend.rate;
  const pace = (kg: number) => `${formatWeight(Math.abs(kg), unit, 2)} per week`;
  const steady = Math.abs(rate) < 0.05;
  const days = `from ${formatShortDay(start)} to ${formatShortDay(end)}`;
  const fact = steady
    ? `Your 7-day average stayed about the same ${days}.`
    : `Your 7-day average went ${rate < 0 ? 'down' : 'up'} by about ${pace(rate)} ${days}.`;

  if (goal === 'maintain') return steady ? `${fact} That matches your goal to maintain.` : fact;
  if ((goal !== 'fat_loss' && goal !== 'muscle_gain') || !paceKg) return fact;
  const planned = `your planned ${pace(paceKg)}`;
  const towardsGoal = goal === 'fat_loss' ? -rate : rate;
  if (steady) return `${fact} You planned ${pace(paceKg)}.`;
  if (towardsGoal < 0) return `${fact} Your goal is to ${goal === 'fat_loss' ? 'lose' : 'gain'} weight.`;
  if (towardsGoal < paceKg * 0.7) return `${fact} That is slower than ${planned}.`;
  if (towardsGoal > paceKg * 1.3) return `${fact} That is faster than ${planned}.`;
  return `${fact} That is close to ${planned}.`;
}
