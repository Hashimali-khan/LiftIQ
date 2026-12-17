import type { WeightEntry } from '../types/stats';
import { unwrap } from './errors';
import { supabase } from './supabase';

const COLUMNS = 'id,measured_on,weight_kg,note';

export interface WeightPage {
  entries: WeightEntry[];
  /** The next older weigh-in, for the change of the last row. */
  older: WeightEntry | undefined;
  next: number | null;
}

/** Newest first. */
export async function fetchWeights(userId: string, offset: number, pageSize: number): Promise<WeightPage> {
  const rows = unwrap(await supabase
    .from('weight_entries').select(COLUMNS)
    .eq('user_id', userId)
    .order('measured_on', { ascending: false })
    .range(offset, offset + pageSize) // one extra row
    .returns<WeightEntry[]>());
  return { entries: rows.slice(0, pageSize), older: rows[pageSize], next: rows.length > pageSize ? offset + pageSize : null };
}

export async function fetchWeighIn(userId: string, day: string): Promise<WeightEntry | null> {
  const { data, error } = await supabase
    .from('weight_entries').select(COLUMNS)
    .eq('user_id', userId).eq('measured_on', day)
    .maybeSingle<WeightEntry>();
  if (error) throw error;
  return data;
}

/** One weigh-in per day: saving the same day again replaces it. */
export async function saveWeighIn(userId: string, entry: Omit<WeightEntry, 'id'>): Promise<WeightEntry> {
  return unwrap(await supabase
    .from('weight_entries')
    .upsert({ ...entry, user_id: userId }, { onConflict: 'user_id,measured_on' })
    .select(COLUMNS)
    .single<WeightEntry>());
}

export async function deleteWeighIn(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('weight_entries').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}
