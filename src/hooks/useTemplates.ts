import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteTemplate, fetchTemplates, saveTemplate } from '../lib/templateService';
import { fetchTemplateRuns } from '../lib/workoutService';
import { useUserId } from './useUserId';

export function useTemplates() {
  const userId = useUserId();
  return useQuery({ queryKey: ['templates', userId], enabled: userId !== '', queryFn: () => fetchTemplates(userId) });
}

/** Finished workouts that were started from a template, newest first. */
export function useTemplateRuns() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['workouts', userId, 'runs'],
    enabled: userId !== '',
    queryFn: () => fetchTemplateRuns(userId),
  });
}

export function useSaveTemplate() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveTemplate,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['templates', userId] }),
  });
}

export function useDeleteTemplate() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTemplate(userId, id),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['templates', userId] }),
  });
}
