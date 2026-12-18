// The set table of the live logger. Saved sets come from the database; rows that are not
// ticked yet are drafts that live only in this browser.
import type { LastSet, LoggedSet, SetValues } from '../types/workout';

export interface DraftSet {
  /** Becomes the id of the saved set, so a retry after a lost answer cannot save it twice. */
  id: string;
  set_number: number;
  is_warmup: boolean;
  /** undefined = untouched, show the suggestion. null = the user emptied the field. */
  weight_kg?: number | null;
  reps?: number | null;
  rir?: number | null;
}

export interface SetRow {
  id: string;
  set_number: number;
  /** '1', '2'… for working sets, 'W' for warm-ups. */
  label: string;
  is_warmup: boolean;
  weight_kg: number | null;
  reps: number | null;
  rir: number | null;
  /** The matching set of the last workout. */
  last: LastSet | null;
  logged: LoggedSet | null;
}

/**
 * Merges saved sets and drafts. An untouched value is suggested from the matching set of the
 * last workout (second working set with second working set), else from the working set above.
 */
export function buildRows(logged: LoggedSet[], drafts: DraftSet[], last: LastSet[], bodyweight = false): SetRow[] {
  const savedIds = new Set(logged.map((set) => set.id));
  const items = [
    ...logged.map((set) => ({ set: set as DraftSet, logged: set as LoggedSet | null })),
    ...drafts.filter((set) => !savedIds.has(set.id)).map((set) => ({ set, logged: null })),
  ].sort((a, b) => a.set.set_number - b.set.set_number);

  let warmups = 0;
  let working = 0;
  let above: SetRow | null = null;
  return items.map(({ set, logged: saved }) => {
    const index = set.is_warmup ? warmups++ : working++;
    const match = last.filter((other) => other.is_warmup === set.is_warmup)[index] ?? null;
    const fallback = set.is_warmup ? null : above;
    const suggest = (key: 'weight_kg' | 'reps' | 'rir') =>
      set[key] !== undefined ? set[key] : match?.[key] ?? fallback?.[key] ?? null;
    const weight = suggest('weight_kg');
    const row: SetRow = {
      id: set.id,
      set_number: set.set_number,
      label: set.is_warmup ? 'W' : String(working),
      is_warmup: set.is_warmup,
      weight_kg: weight === null && bodyweight && set.weight_kg === undefined ? 0 : weight,
      reps: suggest('reps'),
      rir: suggest('rir'),
      last: match,
      logged: saved,
    };
    if (!set.is_warmup) above = row;
    return row;
  });
}

/** `count` untouched rows after the existing ones. */
export function blankDrafts(count: number, existing: { set_number: number }[]): DraftSet[] {
  const start = Math.max(0, ...existing.map((set) => set.set_number));
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    id: crypto.randomUUID(),
    set_number: start + i + 1,
    is_warmup: false,
  }));
}

/** Why these values cannot be saved, or null if they can. */
export function setProblem(set: { [K in keyof SetValues]: SetValues[K] | null }): string | null {
  const { weight_kg: weight, reps, rir } = set;
  if (weight === null) return 'Enter the weight. Use 0 for bodyweight.';
  if (weight < 0 || weight > 1000) return 'Check the weight.';
  if (reps === null || reps < 1 || reps > 200) return 'Enter 1 to 200 reps.';
  if (rir === null && !set.is_warmup) return 'Enter RIR: how many more reps you could have done.';
  if (rir !== null && rir > 10) return 'RIR goes from 0 to 10.';
  return null;
}
