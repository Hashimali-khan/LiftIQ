import { expect, it } from 'vitest';
import { addDaysISO, localDateISO } from './dates';
import { estimateSchema, foodSchema, toNumber } from './foodSchema';

const food = {
  name: 'Roti', calories: 120, protein_g: 4, carbs_g: 22, fat_g: 1.5, fiber_g: 3,
  meal_type: 'lunch', eaten_on: localDateISO(), servings: 1,
};
const ok = (changes: object) => foodSchema.safeParse({ ...food, ...changes }).success;

it('accepts a food and rejects missing or impossible values', () => {
  expect(ok({})).toBe(true);
  expect(ok({ calories: 0 })).toBe(true);
  for (const bad of [
    { name: '  ' }, { calories: undefined }, { protein_g: -1 }, { fat_g: 1000 }, { meal_type: 'brunch' },
    { eaten_on: '' }, { eaten_on: addDaysISO(localDateISO(), 1) }, { servings: 0 }, { calories: 6000, servings: 2 },
  ]) expect(ok(bad), JSON.stringify(bad)).toBe(false);
});

it('needs at least one row in an estimate', () => {
  const { servings: _servings, meal_type, eaten_on, ...item } = food;
  expect(estimateSchema.safeParse({ meal_type, eaten_on, items: [item] }).success).toBe(true);
  expect(estimateSchema.safeParse({ meal_type, eaten_on, items: [] }).success).toBe(false);
});

it('does not read an empty field as 0', () => {
  expect(['', ' ', 'abc', '1,5', '2.5', 3].map(toNumber)).toEqual([undefined, undefined, undefined, 1.5, 2.5, 3]);
});
