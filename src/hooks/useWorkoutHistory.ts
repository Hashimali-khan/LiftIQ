import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchHistory } from '../lib/workoutService';
import { useUserId } from './useUserId';

const PAGE_SIZE = 10;

/** Finished workouts, newest first, one page at a time. */
export function useWorkoutHistory() {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: ['workouts', userId, 'history'],
    enabled: userId !== '',
    queryFn: ({ pageParam }) => fetchHistory(userId, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (page) => page.next,
  });
}
