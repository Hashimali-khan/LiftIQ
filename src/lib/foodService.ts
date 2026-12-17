import type { FoodEntry } from '../types/nutrition';
import { unwrap } from './errors';
import { supabase } from './supabase';

const COLUMNS = 'id,name,eaten_on,meal_type,calories,protein_g,carbs_g,fat_g,fiber_g,source,created_at';

export type NewFoodEntry = Omit<FoodEntry, 'created_at'>;

export async function fetchFoodDay(userId: string, day: string): Promise<FoodEntry[]> {
  return unwrap(await supabase
    .from('food_entries').select(COLUMNS)
    .eq('user_id', userId).eq('eaten_on', day)
    .order('created_at').order('id')
    .returns<FoodEntry[]>());
}

/** The last entries of any day, newest first. */
export async function fetchRecentFoods(userId: string): Promise<FoodEntry[]> {
  return unwrap(await supabase
    .from('food_entries').select(COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100)
    .returns<FoodEntry[]>());
}

/**
 * Adds or changes entries, all or none. The ids are made in the browser, so repeating a
 * request whose answer was lost does not log the food twice.
 */
export async function saveFood(userId: string, entries: NewFoodEntry[]): Promise<void> {
  const saved = unwrap(await supabase
    .from('food_entries')
    .upsert(entries.map((entry) => ({ ...entry, user_id: userId })), { onConflict: 'id' })
    .select('id')
    .returns<{ id: string }[]>());
  if (saved.length !== entries.length) throw new Error('The food was not saved. Please try again.');
}

export async function deleteFood(userId: string, id: string): Promise<void> {
  const { error } = await supabase.from('food_entries').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}
