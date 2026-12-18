import { expect, it } from 'vitest';
import { addDaysISO, isLocalISO, localDateISO, yearsAgoISO } from './dates';

it('uses the local calendar date', () => {
  expect(localDateISO(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  expect(localDateISO(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
});

it('counts back whole years', () => {
  expect(yearsAgoISO(13, new Date(2026, 11, 18))).toBe('2013-12-18');
});

it('adds days across months, years and leap days', () => {
  expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDaysISO('2026-03-01', -1)).toBe('2026-02-28');
  expect(addDaysISO('2028-02-28', 1)).toBe('2028-02-29');
});

it('accepts only real dates', () => {
  expect(isLocalISO('2026-12-18')).toBe(true);
  for (const bad of ['2026-02-30', '2026-2-3', '', 'today', '2026-12-18T00:00:00Z']) expect(isLocalISO(bad)).toBe(false);
});
