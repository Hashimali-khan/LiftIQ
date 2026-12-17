import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AI_TIMEOUT_MS, api } from '../lib/api';
import { addDaysISO } from '../lib/dates';
import { deleteFood, fetchFoodDay, fetchRecentFoods, saveFood, type NewFoodEntry } from '../lib/foodService';
import type { FoodSummary, MealEstimate } from '../types/nutrition';
import { useUserId } from './useUserId';

export function useFoodDay(day: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['food', userId, 'day', day],
    enabled: userId !== '',
    queryFn: () => fetchFoodDay(userId, day),
  });
}

export function useRecentFoods() {
  const userId = useUserId();
  return useQuery({ queryKey: ['food', userId, 'recent'], enabled: userId !== '', queryFn: () => fetchRecentFoods(userId) });
}

/** Totals, targets and adherence of the 7 days up to and including `lastDay`. */
export function useFoodWeek(lastDay: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['food', userId, 'summary', lastDay],
    enabled: userId !== '',
    queryFn: () => {
      const params = new URLSearchParams({
        from: addDaysISO(lastDay, -6),
        to: lastDay,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      });
      return api<FoodSummary>(`/food/summary?${params}`);
    },
  });
}

function useFoodMutation<T>(mutationFn: (userId: string, input: T) => Promise<void>) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: T) => mutationFn(userId, input),
    // Also after an error: the change may have been saved although the answer was lost.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['food', userId] }),
  });
}

export const useSaveFood = () => useFoodMutation<NewFoodEntry[]>(saveFood);
export const useDeleteFood = () => useFoodMutation<string>(deleteFood);

/** Saves nothing. */
export function useMealEstimate() {
  return useMutation({
    mutationFn: (text: string) =>
      api<MealEstimate>('/food/estimate', { method: 'POST', body: { text }, timeoutMs: AI_TIMEOUT_MS }),
  });
}
