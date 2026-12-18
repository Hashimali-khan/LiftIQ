import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { unwrap } from '../lib/errors';
import { supabase } from '../lib/supabase';
import { useUserId } from './useUserId';

interface WaterEntry {
  id: string;
  ml: number;
}

/** The drinks of one local day, oldest first. */
export function useWater(day: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['water', userId, day],
    enabled: userId !== '',
    queryFn: async () => unwrap(await supabase
      .from('water_entries').select('id,ml')
      .eq('user_id', userId).eq('drank_on', day)
      .order('created_at').order('id')
      .returns<WaterEntry[]>()),
  });
}

function useWaterMutation<T>(day: string, write: (userId: string, input: T) => PromiseLike<{ error: unknown }>) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => {
      const { error } = await write(userId, input);
      if (error) throw error;
    },
    // The total on screen is always what the database has.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['water', userId, day] }),
  });
}

export const useAddWater = (day: string) =>
  useWaterMutation<number>(day, (user_id, ml) => supabase.from('water_entries').insert({ user_id, drank_on: day, ml }));

export const useRemoveWater = (day: string) =>
  useWaterMutation<string>(day, (userId, id) =>
    supabase.from('water_entries').delete().eq('user_id', userId).eq('id', id));
