import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ExerciseForm } from '../lib/exerciseSchema';
import { deleteExercise, fetchExercises, fetchFavourites, saveExercise, setArchived, setFavourite } from '../lib/exerciseService';
import { statsKey } from './useStats';
import { useUserId } from './useUserId';

const listKey = (userId: string) => ['exercises', userId, 'list'] as const;
const favouritesKey = (userId: string) => ['exercises', userId, 'favourites'] as const;

/** Presets plus the user's own exercises, without archived ones. */
export function useExercises() {
  const userId = useUserId();
  return useQuery({ queryKey: listKey(userId), enabled: userId !== '', queryFn: fetchExercises });
}

export function useFavourites() {
  const userId = useUserId();
  return useQuery({ queryKey: favouritesKey(userId), enabled: userId !== '', queryFn: () => fetchFavourites(userId) });
}

export function useSetFavourite() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, favourite }: { id: string; favourite: boolean }) => setFavourite(userId, id, favourite),
    onSuccess: async (_result, { id, favourite }) => {
      await queryClient.cancelQueries({ queryKey: favouritesKey(userId) });
      queryClient.setQueryData<string[]>(favouritesKey(userId), (ids = []) =>
        favourite ? [...ids.filter((other) => other !== id), id] : ids.filter((other) => other !== id)
      );
    },
  });
}

/** Names and muscle groups appear in workouts, templates and statistics too, so those are refreshed as well. */
function useRefreshExercises() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: listKey(userId) }),
    queryClient.invalidateQueries({ queryKey: ['workouts', userId] }),
    queryClient.invalidateQueries({ queryKey: ['templates', userId] }),
    queryClient.invalidateQueries({ queryKey: statsKey(userId) }),
  ]);
}

export function useSaveExercise() {
  const userId = useUserId();
  const refresh = useRefreshExercises();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: ExerciseForm }) => saveExercise(userId, values, id),
    onSuccess: () => void refresh(),
  });
}

export function useDeleteExercise() {
  const userId = useUserId();
  const refresh = useRefreshExercises();
  return useMutation({
    mutationFn: (id: string) => deleteExercise(userId, id),
    onSuccess: () => void refresh(),
  });
}

export function useRestoreExercise() {
  const userId = useUserId();
  const refresh = useRefreshExercises();
  return useMutation({
    mutationFn: (id: string) => setArchived(userId, id, false),
    onSuccess: () => void refresh(),
  });
}
