import { z } from 'zod';
import { MEAL_TYPES } from '../types/nutrition';
import { localDateISO } from './dates';

const MAX_CALORIES = 9999;
const MAX_GRAMS = 999;

const amount = (what: string, max: number) =>
  z.number({ error: `Enter ${what}.` }).min(0, 'Use 0 or more.').max(max, `Use at most ${max}.`);

export const mealShape = {
  meal_type: z.enum(MEAL_TYPES, { error: 'Choose a meal.' }),
  eaten_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.')
    .refine((value) => value <= localDateISO(), 'This date is in the future.'),
};

export const foodShape = {
  name: z.string().trim().min(1, 'Enter a name.').max(200, 'Use at most 200 characters.'),
  calories: amount('the calories', MAX_CALORIES),
  protein_g: amount('the protein', MAX_GRAMS),
  carbs_g: amount('the carbs', MAX_GRAMS),
  fat_g: amount('the fat', MAX_GRAMS),
  fiber_g: amount('the fiber', MAX_GRAMS),
};

/** Nutrients are per serving. `servings` is multiplied in when saving. */
export const foodSchema = z
  .object({
    ...foodShape,
    ...mealShape,
    servings: z.number({ error: 'Enter a number.' }).min(0.25, 'Use at least 0.25.').max(20, 'Use at most 20.'),
  })
  .refine(
    (food) =>
      food.calories * food.servings <= MAX_CALORIES &&
      [food.protein_g, food.carbs_g, food.fat_g, food.fiber_g].every((grams) => grams * food.servings <= MAX_GRAMS),
    { path: ['servings'], message: 'This is too much for one entry.' }
  );
export type FoodForm = z.infer<typeof foodSchema>;

export const estimateSchema = z.object({
  ...mealShape,
  items: z.array(z.object(foodShape)).min(1, 'Keep at least one food.'),
});
export type EstimateForm = z.infer<typeof estimateSchema>;

/** For number inputs: an empty field is missing, not 0. */
export const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') return Number.isNaN(value) ? undefined : value;
  const text = String(value ?? '').trim().replace(',', '.');
  return text === '' || Number.isNaN(Number(text)) ? undefined : Number(text);
};
