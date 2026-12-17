import { describe, expect, it } from 'vitest';
import type { Totals } from '../types/stats';
import { partLabel, reportStats } from './report';

const empty: Totals = {
  start: '2026-03-02', end: '2026-03-08', sessions: 0, working_sets: 0, volume_kg: 0, prs: 0, logged_food_days: 0,
  avg_calories: null, avg_protein_g: null, avg_target_calories: null, adherence_percent: null, weigh_ins: 0,
  weight_start_kg: null, weight_end_kg: null, weight_change_kg: null, weight_avg_kg: null, best_streak_days: 0,
};
const stat = (stats: ReturnType<typeof reportStats>, label: string) => stats.find((item) => item.label === label)!;

describe('reportStats', () => {
  it('shows the difference from the period before', () => {
    const now = { ...empty, sessions: 2, volume_kg: 2320, avg_calories: 2033.3, adherence_percent: 67, weight_avg_kg: 80.2 };
    const before = { ...empty, sessions: 3, volume_kg: 1000, avg_calories: 1500, adherence_percent: 80, weight_avg_kg: 81 };
    const stats = reportStats(now, before, 132, 'kg');
    expect(stat(stats, 'Workouts').delta).toBe('−1');
    expect(stat(stats, 'Total volume').delta).toBe('+132%');
    expect(stat(stats, 'Average calories').delta).toBe('+533 kcal');
    expect(stat(stats, 'Adherence').delta).toBe('−13 points');
    expect(stat(stats, 'Average weight').delta).toBe('−0.8 kg');
  });
  it('invents nothing for an empty period', () => {
    const stats = reportStats(empty, empty, null, 'kg');
    expect(stat(stats, 'Workouts')).toMatchObject({ value: '0', delta: '0' });
    for (const label of ['Average calories', 'Adherence', 'Average weight']) {
      expect(stat(stats, label)).toMatchObject({ value: '–', delta: null });
    }
    expect(stat(stats, 'Total volume').delta).toBeNull();
  });
});

describe('partLabel', () => {
  it('names the weeks of a month', () => {
    expect(partLabel('month', { start: '2026-03-30', end: '2026-03-31' })).toBe('30–31');
    expect(partLabel('month', { start: '2026-03-01', end: '2026-03-01' })).toBe('1');
  });
});
