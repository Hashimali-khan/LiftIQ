import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { queryClient } from '../lib/queryClient';
import { endRecovery } from '../lib/recovery';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AuthContextType {
  user: User | null;
  /** True until the stored session has been read. */
  loading: boolean;
  isConfigured: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Who is signed in. Profile data lives in useProfile. */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // Fires once with the stored session, then on every sign-in, refresh and sign-out.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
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
    if (loading || userId) return;
    queryClient.clear(); // never show one user's cached data to the next
    endRecovery();
  }, [loading, userId]);

  const signOut = async () => {
    // The local session is removed even if the server cannot be reached or the account is gone.
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, isConfigured: isSupabaseConfigured, signOut }}>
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
