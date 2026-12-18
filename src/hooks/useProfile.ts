import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import type { Goal } from '../lib/profileSchema';
import { supabase } from '../lib/supabase';
import type { WeightUnit } from '../lib/units';
import { statsKey } from './useStats';

export interface UserProfile {
  user_id: string;
  name: string;
  sex: 'male' | 'female' | null;
  date_of_birth: string | null;
  height_cm: number | null;
  activity_level: 'sedentary' | 'light' | 'moderate' | 'very' | 'extra' | null;
  unit_pref: WeightUnit | null;
  goal_weight_kg: number | null;
  goal: Goal | null;
  pace_kg_per_week: number | null;
  onboarded_at: string | null;
  rest_seconds_default: number;
  plate_step_kg: number;
}

const profileKey = (userId: string | undefined) => ['profile', userId] as const;

/** The signed-in user's profile row. `data` is null if the row does not exist yet. */
export function useProfile() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: profileKey(user?.id),
    enabled: user !== null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user!.id)
        .maybeSingle<UserProfile>();
      if (error) throw error;
      return data;
    },
  });
  const profile = query.data ?? null;
  return {
    ...query,
    profile,
    unit: profile?.unit_pref ?? ('kg' as WeightUnit),
    displayName: profile?.name || user?.email?.split('@')[0] || 'Athlete',
  };
}

/** Saves some profile columns. Resolves only after the database has accepted them. */
export function useUpdateProfile() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: Partial<Omit<UserProfile, 'user_id'>>) => {
      if (!user) throw new Error('Please sign in again.');
      // Upsert, so an account whose profile row is missing can still finish onboarding.
      const { data, error } = await supabase
        .from('profiles')
        .upsert({ ...changes, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
        .select('*')
        .single<UserProfile>();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKey(profile.user_id), profile);
      // Goal progress, plateaus and suggestions depend on the goal, the goal weight and the plate step.
      void queryClient.invalidateQueries({ queryKey: statsKey(profile.user_id) });
    },
  });
}
