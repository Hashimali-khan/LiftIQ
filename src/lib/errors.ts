/** A message for the user. Supabase errors are plain objects in some versions, not Error instances. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const message = (error as { message?: unknown } | null)?.message;
  if (typeof message !== 'string' || !message) return fallback;
  return /failed to fetch|networkerror|load failed/i.test(message)
    ? 'Could not reach the server. Check your connection.'
    : message;
}
