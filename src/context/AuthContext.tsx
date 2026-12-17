import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { queryClient } from '../lib/queryClient';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface UserProfile {
  user_id: string;
  name: string;
  sex?: 'male' | 'female';
  date_of_birth?: string;
  height_cm?: number;
  activity_level?: string;
  unit_pref?: 'kg' | 'lb';
  goal_weight_kg?: number;
  goal?: 'fat_loss' | 'muscle_gain' | 'maintain' | 'recomp' | null;
  pace_kg_per_week?: number | null;
  onboarded_at?: string | null;
  rest_seconds_default?: number;
  plate_step_kg?: number;
  /** @deprecated Targets move to the active nutrition plan in Stage 3. */
  calorie_target?: number;
  /** @deprecated Targets move to the active nutrition plan in Stage 3. */
  protein_target_g?: number;
}

export type ProfileStatus = 'loading' | 'ready' | 'error';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  profileStatus: ProfileStatus;
  displayName: string;
  loading: boolean;
  isConfigured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUpWithEmail: (email: string, password: string, name: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const currentUserId = useRef<string | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('loading');
  const [loading, setLoading] = useState<boolean>(true);

  const fetchProfile = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    // Ignore an answer for a user who has since signed out or been replaced.
    if (currentUserId.current !== userId) return;
    if (error) {
      setProfileStatus('error');
      return;
    }
    setProfile(data as UserProfile | null);
    setProfileStatus('ready');
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    // Fires once with the stored session, then on every sign-in, refresh and sign-out.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const nextUser = nextSession?.user ?? null;
      setSession(nextSession);
      // Token refreshes deliver a new object for the same user. Keep the old one so
      // effects that depend on `user` do not run again in the middle of a workout.
      setUser((prev) =>
        prev && nextUser && prev.id === nextUser.id && prev.email === nextUser.email ? prev : nextUser
      );
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const userId = user?.id ?? null;
  useEffect(() => {
    currentUserId.current = userId;
    setProfile(null);
    setProfileStatus('loading');
    if (userId) void fetchProfile(userId);
    else queryClient.clear(); // never show one user's cached data to the next
  }, [userId]);

  const signInWithEmail = async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      return { error: new Error('Supabase is not configured yet. Please update .env') };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signUpWithEmail = async (email: string, password: string, name: string) => {
    if (!isSupabaseConfigured) {
      return { error: new Error('Supabase is not configured yet. Please update .env') };
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name || 'Athlete',
          full_name: name || 'Athlete',
        },
      },
    });
    return { error };
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (user) {
      setProfileStatus('loading');
      await fetchProfile(user.id);
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user || !isSupabaseConfigured) {
      return { error: new Error('Not authenticated') };
    }
    const { error } = await supabase
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('user_id', user.id);

    if (!error) {
      await fetchProfile(user.id);
    }
    return { error };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        profileStatus,
        displayName: profile?.name || user?.email?.split('@')[0] || 'Athlete',
        loading,
        isConfigured: isSupabaseConfigured,
        signInWithEmail,
        signUpWithEmail,
        signOut,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

