import { describe, expect, it } from 'vitest';
import type { LastSet, LoggedSet } from '../types/workout';
import { blankDrafts, buildRows, setProblem } from './setRows';

const last = (weight_kg: number, reps: number, is_warmup = false): LastSet => ({
  weight_kg, reps, rir: is_warmup ? null : 2, is_warmup, started_at: '2026-12-11T10:00:00Z',
});
const lastTime = [last(40, 10, true), last(80, 8), last(82.5, 6)];
const values = (rows: ReturnType<typeof buildRows>) => rows.map((row) => [row.label, row.weight_kg, row.reps, row.rir]);

describe('buildRows', () => {
  it('pre-fills from the matching set, then from the row above', () => {
    expect(values(buildRows([], blankDrafts(3, []), lastTime))).toEqual([['1', 80, 8, 2], ['2', 82.5, 6, 2], ['3', 82.5, 6, 2]]);
  });

  it('matches warm-ups with warm-ups', () => {
    const [first, second] = blankDrafts(2, []);
    expect(values(buildRows([], [{ ...first, is_warmup: true }, second], lastTime))).toEqual([['W', 40, 10, null], ['1', 80, 8, 2]]);
  });

  it('keeps what the user typed, also an emptied field', () => {
    const [draft] = blankDrafts(1, []);
    expect(values(buildRows([], [{ ...draft, weight_kg: 90, reps: null }], lastTime))).toEqual([['1', 90, null, 2]]);
  });

  it('leaves values empty without history, except 0 kg for bodyweight', () => {
    const drafts = blankDrafts(1, []);
    expect(values(buildRows([], drafts, []))).toEqual([['1', null, null, null]]);
    expect(values(buildRows([], drafts, [], true))).toEqual([['1', 0, null, null]]);
  });

  it('shows a saved set once, and its draft again when the set is gone', () => {
    const drafts = blankDrafts(2, []);
    const saved: LoggedSet = { ...last(85, 5), id: drafts[0].id, set_number: 1, is_pr_weight: false, is_pr_e1rm: false };
    expect(buildRows([saved], drafts, lastTime).map((row) => row.logged !== null)).toEqual([true, false]);
    expect(buildRows([], drafts, lastTime).map((row) => row.logged !== null)).toEqual([false, false]);
  });

  it('numbers new rows after the highest existing one', () => {
    expect(blankDrafts(2, [{ set_number: 1 }, { set_number: 4 }]).map((row) => row.set_number)).toEqual([5, 6]);
    expect(blankDrafts(-1, [])).toEqual([]);
  });
});

it('checks a set before it is saved', () => {
  const set = { weight_kg: 80, reps: 8, rir: 2, is_warmup: false };
  expect(setProblem(set)).toBeNull();
  expect(setProblem({ ...set, weight_kg: 0 })).toBeNull();
  expect(setProblem({ ...set, rir: null, is_warmup: true })).toBeNull();
  for (const bad of [{ weight_kg: null }, { reps: null }, { reps: 0 }, { rir: null }, { rir: 11 }]) {
    expect(setProblem({ ...set, ...bad })).not.toBeNull();
  }
});
