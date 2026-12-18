import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

/** The parts of GET /api/v1/me used by the UI. The profile itself comes from useProfile. */
export interface Me {
  latest_weight: { measured_on: string; weight_kg: number } | null;
  active_plan: { goal: string; calories: number; protein_g: number; carbs_g: number; fat_g: number } | null;
}

export function useMe() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['me', user?.id],
    enabled: user !== null,
    queryFn: () => api<Me>('/me'),
    staleTime: 0, // weigh-ins and plans change on other screens
  });
}
