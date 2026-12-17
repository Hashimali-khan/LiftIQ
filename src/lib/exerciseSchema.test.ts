import { expect, it } from 'vitest';
import type { Exercise } from '../types/workout';
import { exerciseSchema, matchesSearch } from './exerciseSchema';

const form = { name: '  Zercher Squat ', muscle_group: 'quads', equipment: 'barbell', movement_type: 'squat', target_muscle: '', description: '' };

it('trims the name and only accepts the vocabulary', () => {
  expect(exerciseSchema.parse(form).name).toBe('Zercher Squat');
  expect(exerciseSchema.safeParse({ ...form, name: '  a ' }).success).toBe(false);
  expect(exerciseSchema.safeParse({ ...form, muscle_group: 'Arms' }).success).toBe(false);
});

it('finds every word in the name, muscle or equipment', () => {
  const exercise: Exercise = {
    id: '1', user_id: null, name: 'Incline Press', muscle_group: 'chest', equipment: 'dumbbell',
    movement_type: 'push', target_muscle: 'Upper Pectoralis', description: null, is_archived: false,
  };
  expect(matchesSearch(exercise, 'press INCLINE')).toBe(true);
  expect(matchesSearch(exercise, 'chest dumbbell')).toBe(true);
  expect(matchesSearch(exercise, '')).toBe(true);
  expect(matchesSearch(exercise, 'press cable')).toBe(false);
});
