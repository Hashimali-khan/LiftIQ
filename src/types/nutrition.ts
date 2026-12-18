import type { Goal } from '../lib/profileSchema';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

export interface Nutrients {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

/** A food with the nutrients of one serving. */
export interface Food extends Nutrients {
  name: string;
  serving?: string;
}

export interface FoodEntry extends Nutrients {
  id: string;
  name: string;
  eaten_on: string;
  /** Older rows may have none. They count as snacks. */
  meal_type: MealType | null;
  source: 'manual' | 'ai';
  created_at: string;
}

/** Response of POST /api/v1/food/estimate. */
export interface MealEstimate {
  items: (Nutrients & { name: string; weight_g: number })[];
}

/** Daily targets, with the calories the user burns. */
export interface Targets extends Nutrients {
  tdee: number;
}

/** Response of GET /api/v1/food/summary. */
export interface FoodSummary {
  days: (Nutrients & {
    date: string;
    entries: number;
    target: Targets | null;
    status: 'not_logged' | 'no_target' | 'under' | 'on_target' | 'over';
  })[];
  logged_days: number;
  on_target_days: number;
  adherence_percent: number | null;
}

export interface PlanPreview extends Targets {
  bmr: number;
  floor_applied: boolean;
}

export interface NutritionPlan extends Targets {
  id: string;
  goal: Goal;
  pace_kg_per_week: number;
  bmr: number;
  explanation: string;
  tips: string[];
  source: 'ai' | 'baseline';
  inputs_snapshot: { weight_kg: number; weight_measured_on: string };
  is_active: boolean;
  created_at: string;
}
