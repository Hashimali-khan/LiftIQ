import { MEAL_TYPES, type Food, type FoodEntry, type MealType, type Nutrients, type Targets } from '../types/nutrition';
import { addDaysISO } from './dates';

export const NUTRIENTS = ['calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'] as const;

const round1 = (value: number) => Math.round(value * 10) / 10;

export function sumNutrients(items: readonly Nutrients[]): Nutrients {
  const total = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  for (const item of items) for (const key of NUTRIENTS) total[key] += item[key];
  for (const key of NUTRIENTS) total[key] = round1(total[key]); // removes 0.1 + 0.2 noise
  return total;
}

export function scaleNutrients(food: Nutrients, servings: number): Nutrients {
  const scaled = { ...sumNutrients([]) };
  for (const key of NUTRIENTS) scaled[key] = round1(food[key] * servings);
  return scaled;
}

export function groupByMeal(entries: readonly FoodEntry[]): Record<MealType, FoodEntry[]> {
  const groups: Record<MealType, FoodEntry[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
  for (const entry of entries) groups[entry.meal_type ?? 'snack'].push(entry);
  return groups;
}

/** The meal someone is most likely logging at this hour. */
export function mealForTime(now: Date = new Date()): MealType {
  const hour = now.getHours();
  if (hour >= 4 && hour < 11) return MEAL_TYPES[0];
  if (hour >= 11 && hour < 16) return MEAL_TYPES[1];
  return hour >= 18 && hour < 23 ? MEAL_TYPES[2] : MEAL_TYPES[3];
}

/** Newest version of each food name. Expects the newest entries first. */
export function distinctFoods(entries: readonly Food[], limit = 12): Food[] {
  const seen = new Map<string, Food>();
  for (const entry of entries) {
    const key = entry.name.trim().toLowerCase();
    if (!seen.has(key)) seen.set(key, entry);
  }
  return [...seen.values()].slice(0, limit);
}

export type Balance = 'empty' | 'on_target' | 'deficit' | 'surplus';

/**
 * Within 10% of the target counts as on target, like adherence on the server. Otherwise
 * deficit and surplus compare with the calories burned (TDEE), not with the target: 100 kcal
 * below a muscle-gain target can still be a surplus.
 */
export function energyBalance(calories: number, entries: number, targets: Targets): Balance {
  if (entries === 0) return 'empty';
  if (Math.abs(calories - targets.calories) <= targets.calories * 0.1) return 'on_target';
  return calories < targets.tdee ? 'deficit' : 'surplus';
}

/** 7 days around `day`, oldest first, never past `today`. */
export function daysAround(day: string, today: string): string[] {
  const inThreeDays = addDaysISO(day, 3);
  const last = inThreeDays > today ? today : inThreeDays;
  return Array.from({ length: 7 }, (_, index) => addDaysISO(last, index - 6));
}

/** True if a plan was made for a body weight at least 2 kg away from the current one. */
export function isPlanOutdated(planWeightKg: number, latestWeightKg: number): boolean {
  return Math.round(Math.abs(planWeightKg - latestWeightKg) * 100) >= 200;
}

/** ('Roti', 2) -> 'Roti × 2', and ('Roti × 2', 2) -> 'Roti × 4' for a food logged before. */
export function nameWithServings(name: string, servings: number): string {
  if (servings === 1) return name;
  const [, base = name, earlier = '1'] = /^(.*) × ([\d.]+)$/.exec(name) ?? [];
  return `${base} × ${Math.round(Number(earlier) * servings * 100) / 100}`;
}
