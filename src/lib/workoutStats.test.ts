import { describe, expect, it } from 'vitest';
import type { LoggedSet } from '../types/workout';
import { e1rmKg, nextTemplate, summarize, typicalMinutes, volumeKg } from './workoutStats';

const set = (weight_kg: number, reps: number, extra: Partial<LoggedSet> = {}): LoggedSet => ({
  id: crypto.randomUUID(), set_number: 1, weight_kg, reps, rir: 2,
  is_warmup: false, is_pr_weight: false, is_pr_e1rm: false, ...extra,
});
const warmup = set(200, 10, { is_warmup: true, rir: null });

// The same hand-calculated values as backend/tests/test_workout_stats.py.
it('computes volume without warm-ups', () => {
  expect(volumeKg([warmup, set(80, 8), set(80, 8), set(82.5, 6)])).toBe(1775);
  expect(volumeKg([warmup])).toBe(0);
});

it('estimates the one-rep max for 1 to 12 reps only', () => {
  expect(e1rmKg(80, 8)).toBe(101.33);
  expect(e1rmKg(85, 6)).toBe(102);
  expect(e1rmKg(60, 12)).toBe(84);
  expect(e1rmKg(60, 13)).toBeNull();
});

it('summarizes a workout', () => {
  const summary = summarize({
    started_at: '2026-12-18T10:00:00Z',
    ended_at: '2026-12-18T11:05:00Z',
    exercises: [
      { sets: [warmup, set(80, 8, { is_pr_weight: true, is_pr_e1rm: true }), set(80, 8)] },
      { sets: [set(20, 10)] },
      { sets: [] },
    ],
  });
  expect(summary).toEqual({ minutes: 65, volumeKg: 1480, workingSets: 3, exercises: 2, prs: 1 });
});

describe('templates', () => {
  const run = (template_id: string, day: number, minutes: number) => ({
    template_id,
    started_at: `2026-12-${day}T10:00:00Z`,
    ended_at: `2026-12-${day}T10:${minutes}:00Z`,
  });
  const runs = [run('a', 17, 50), run('b', 16, 30), run('a', 15, 40)]; // newest first

  it('averages the length of past runs', () => {
    expect(typicalMinutes('a', runs)).toBe(45);
    expect(typicalMinutes('c', runs)).toBeNull();
  });
  it('suggests a template never done, then the one done longest ago', () => {
    expect(nextTemplate([{ id: 'a' }, { id: 'b' }, { id: 'c' }], runs)?.id).toBe('c');
    expect(nextTemplate([{ id: 'a' }, { id: 'b' }], runs)?.id).toBe('b');
    expect(nextTemplate([], runs)).toBeUndefined();
  });
});
