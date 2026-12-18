import { describe, expect, it } from 'vitest';
import commonFoods from '../data/common-foods.json';
import type { FoodEntry } from '../types/nutrition';
import {
  daysAround, distinctFoods, energyBalance, groupByMeal, isPlanOutdated, mealForTime, nameWithServings, scaleNutrients, sumNutrients,
} from './nutrition';

const entry = (changes: Partial<FoodEntry>): FoodEntry => ({
  id: 'x', name: 'Roti', eaten_on: '2026-12-18', meal_type: 'lunch', source: 'manual', created_at: '',
  calories: 120.1, protein_g: 4.1, carbs_g: 22, fat_g: 1.5, fiber_g: 3, ...changes,
});

describe('totals', () => {
  it('are the sum of the entries', () => {
    expect(sumNutrients([entry({}), entry({ calories: 0.2, protein_g: 0.2 })])).toEqual({
      calories: 120.3, protein_g: 4.3, carbs_g: 44, fat_g: 3, fiber_g: 6,
    });
    expect(sumNutrients([]).calories).toBe(0);
  });
  it('scale with servings', () => {
    expect(scaleNutrients(entry({}), 2.5)).toEqual({ calories: 300.3, protein_g: 10.3, carbs_g: 55, fat_g: 3.8, fiber_g: 7.5 });
  });
});

it('groups by meal and treats a missing meal as a snack', () => {
  const groups = groupByMeal([entry({ id: 'a' }), entry({ id: 'b', meal_type: null })]);
  expect(groups.lunch.map(({ id }) => id)).toEqual(['a']);
  expect(groups.snack.map(({ id }) => id)).toEqual(['b']);
});

it('suggests a meal for the time of day', () => {
  expect([3, 8, 13, 17, 20, 23].map((hour) => mealForTime(new Date(2026, 0, 1, hour)))).toEqual([
    'snack', 'breakfast', 'lunch', 'snack', 'dinner', 'snack',
  ]);
});

it('keeps the newest version of each food', () => {
  const foods = distinctFoods([entry({ calories: 1 }), entry({ name: ' roti ', calories: 2 }), entry({ name: 'Daal' })]);
  expect(foods.map(({ name, calories }) => [name, calories])).toEqual([['Roti', 1], ['Daal', 120.1]]);
});

describe('energy balance', () => {
  const gain = { tdee: 2759, calories: 3034, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  it('compares with the target first, then with the calories burned', () => {
    expect(energyBalance(0, 0, gain)).toBe('empty');
    expect(energyBalance(2731, 1, gain)).toBe('on_target');
    expect(energyBalance(2700, 1, gain)).toBe('deficit');
    expect(energyBalance(3400, 1, gain)).toBe('surplus');
    // Above a fat-loss target but below the calories burned is still a deficit.
    expect(energyBalance(2600, 1, { ...gain, calories: 2209 })).toBe('deficit');
  });
});

it('shows 7 real days and never a future one', () => {
  expect(daysAround('2026-12-18', '2026-12-18')).toEqual([
    '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18',
  ]);
  expect(daysAround('2026-12-01', '2026-12-18')[3]).toBe('2026-12-01');
});

it('asks for a new plan from exactly 2 kg', () => {
  expect(isPlanOutdated(80.1, 78.1)).toBe(true);
  expect(isPlanOutdated(78.1, 80.1)).toBe(true);
  expect(isPlanOutdated(80, 78.01)).toBe(false);
});

it('writes the servings in the name', () => {
  expect(nameWithServings('Roti', 1)).toBe('Roti');
  expect(nameWithServings('Roti', 2)).toBe('Roti × 2');
  expect(nameWithServings('Roti × 2', 1.5)).toBe('Roti × 3');
});

describe('common foods', () => {
  it('have unique names and consistent numbers', () => {
    expect(commonFoods.length).toBeGreaterThanOrEqual(50);
    expect(new Set(commonFoods.map(({ name }) => name.toLowerCase())).size).toBe(commonFoods.length);
    for (const food of commonFoods) {
      const fromMacros = 4 * food.protein_g + 4 * food.carbs_g + 9 * food.fat_g;
      expect(Math.abs(fromMacros - food.calories), food.name).toBeLessThanOrEqual(Math.max(15, food.calories * 0.1));
      expect(food.fiber_g, food.name).toBeLessThanOrEqual(food.carbs_g);
    }
  });
});
