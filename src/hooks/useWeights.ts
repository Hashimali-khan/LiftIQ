import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteWeighIn, fetchWeighIn, fetchWeights, saveWeighIn } from '../lib/weightService';
import type { WeightEntry } from '../types/stats';
import { statsKey } from './useStats';
import { useUserId } from './useUserId';

const PAGE_SIZE = 10;

export function useWeightHistory() {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: ['weights', userId, 'history'],
    enabled: userId !== '',
    queryFn: ({ pageParam }) => fetchWeights(userId, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (page) => page.next,
  });
}

/** The weigh-in of one day, or null. */
export function useWeighIn(day: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['weights', userId, 'day', day],
    enabled: userId !== '' && day !== '',
    queryFn: () => fetchWeighIn(userId, day),
  });
}

function useWeightMutation<Input, Result>(mutationFn: (userId: string, input: Input) => Promise<Result>) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => mutationFn(userId, input),
    // Also after an error: the change may have been saved although the answer was lost.
    onSettled: () => Promise.all(
      [['weights', userId], ['me', userId], statsKey(userId)].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    ),
  });
}

export const useSaveWeighIn = () => useWeightMutation<Omit<WeightEntry, 'id'>, WeightEntry>(saveWeighIn);
export const useDeleteWeighIn = () => useWeightMutation<string, void>(deleteWeighIn);
