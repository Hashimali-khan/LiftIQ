import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Goal } from '../lib/profileSchema';
import type { NutritionPlan, PlanPreview } from '../types/nutrition';
import { useDebounced } from './useDebounced';
import { statsKey } from './useStats';
import { useUserId } from './useUserId';

/** The server stops waiting for the AI after 25 s and saves the calculated plan. */
const GENERATE_TIMEOUT_MS = 45_000;

export interface GoalChoice {
  goal: Goal;
  pace_kg_per_week: number;
}

const plansKey = (userId: string) => ['plans', userId] as const;

/** `data` is null when the user has no plan yet. */
export function useActivePlan() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'active'],
    enabled: userId !== '',
    queryFn: () => api<NutritionPlan | null>('/plans/active'),
  });
}

export function usePlanHistory() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'history'],
    enabled: userId !== '',
    queryFn: () => api<NutritionPlan[]>('/plans'),
  });
}

/** The calculated targets for a goal, without AI and without saving. */
export function usePlanPreview(choice: GoalChoice | null) {
  const userId = useUserId();
  const query = useDebounced(
    choice ? `goal=${choice.goal}&pace_kg_per_week=${choice.pace_kg_per_week}` : '', 300
  );
  return useQuery({
    queryKey: [...plansKey(userId), 'preview', query],
    enabled: userId !== '' && query !== '',
    queryFn: () => api<PlanPreview>(`/plans/preview?${query}`),
    placeholderData: keepPreviousData,
    staleTime: 0, // depends on the latest weigh-in and the profile
  });
}

function usePlanMutation<T>(mutationFn: (input: T) => Promise<NutritionPlan>) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (plan) => queryClient.setQueryData([...plansKey(userId), 'active'], plan),
    // The targets appear in the food summary, and the server copies the goal to the profile.
    onSettled: () => {
      for (const queryKey of [plansKey(userId), ['food', userId, 'summary'], ['profile', userId], ['me', userId], statsKey(userId)]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export const useGeneratePlan = () =>
  usePlanMutation((choice: GoalChoice) =>
    api<NutritionPlan>('/plans/generate', { method: 'POST', body: choice, timeoutMs: GENERATE_TIMEOUT_MS }));

export const useActivatePlan = () =>
  usePlanMutation((id: string) => api<NutritionPlan>(`/plans/${id}/activate`, { method: 'POST' }));
