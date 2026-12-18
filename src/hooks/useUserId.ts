import { useAuth } from '../context/AuthContext';

/** For screens behind RequireUser, where someone is always signed in. */
export function useUserId(): string {
  const { user } = useAuth();
  // Empty for one render while signing out. Queries are disabled then, and RLS rejects writes.
  return user?.id ?? '';
}
