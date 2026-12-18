const CODE_MESSAGES: Record<string, string> = {
  PGRST116: 'This no longer exists. It may have been deleted on another device.',
  P0002: 'This no longer exists. It may have been deleted on another device.',
  PGRST202: 'The database is missing an update (see docs/PROGRESS.md).',
  PGRST204: 'The database is missing an update (see docs/PROGRESS.md).',
  '42703': 'The database is missing an update (see docs/PROGRESS.md).',
  '42501': 'You do not have access to this.',
  '23514': 'One of the values is outside the allowed range.',
};

/** The Postgres or PostgREST error code, if there is one. */
export function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/** A message for the user. Supabase errors are plain objects in some versions, not Error instances. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const known = CODE_MESSAGES[errorCode(error) ?? ''];
  if (known) return known;
  const message = (error as { message?: unknown } | null)?.message;
  if (typeof message !== 'string' || !message) return fallback;
  if (/timeouterror|timed out/i.test(message)) return 'The server took too long to answer. Please try again.';
  return /failed to fetch|networkerror|load failed/i.test(message)
    ? 'Could not reach the server. Check your connection.'
    : message;
}

/** Returns the data of a Supabase response, or throws its error. */
export function unwrap<T>(response: { data: T; error: unknown }): NonNullable<T> {
  if (response.error) throw response.error;
  return response.data as NonNullable<T>;
}
