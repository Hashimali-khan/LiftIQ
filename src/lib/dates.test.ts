import { expect, it } from 'vitest';
import { localDateISO, yearsAgoISO } from './dates';

it('uses the local calendar date', () => {
  expect(localDateISO(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  expect(localDateISO(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
});

it('counts back whole years', () => {
  expect(yearsAgoISO(13, new Date(2026, 11, 18))).toBe('2013-12-18');
});
