-- Migration 11: internal functions cannot be called through the API.
-- handle_new_user() is the trigger that creates a profile for a new account. rls_auto_enable()
-- exists only in some Supabase projects. Neither is meant to be called by a visitor or a user.
-- Safe to run again.

revoke execute on function public.handle_new_user() from public, anon, authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
