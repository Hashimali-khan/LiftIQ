-- LiftIQ migration 09: keeps cached reports honest.
--
-- Finished weeks and months are stored in `reports`, but past food, weigh-ins and sets can
-- still be edited. Triggers delete the stored reports an edit affects, and the backend
-- rebuilds them the next time they are opened. No user data is touched: `reports` holds only
-- numbers that can be calculated again. Safe to run more than once.

begin;

-- The day a workout belongs to depends on the user's time zone, so the zone is part of the cache.
alter table public.reports add column if not exists tz text not null default 'UTC';

-- Only the backend writes reports.
revoke insert, update, delete, truncate on public.reports from anon, authenticated;

-- A report covers its own period and compares it with the one before (at most 31 days
-- earlier). One extra day on each side covers every time zone.
-- SECURITY DEFINER because users may not write to reports. Not callable by users.
create or replace function public.forget_reports(p_user_id uuid, p_day date)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.reports r
  where r.user_id = p_user_id
    and p_day between r.period_start - 32 and r.period_end + 1;
$$;

create or replace function public.forget_reports_of_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
  v_day date;
begin
  -- The old and the new row: an edit can move an entry to another day.
  for v_row in
    select r from unnest(array[
      case when tg_op <> 'INSERT' then to_jsonb(old) end,
      case when tg_op <> 'DELETE' then to_jsonb(new) end
    ]) r where r is not null
  loop
    v_day := case tg_table_name
      when 'food_entries' then (v_row ->> 'eaten_on')::date
      when 'weight_entries' then (v_row ->> 'measured_on')::date
      when 'workout_sessions' then ((v_row ->> 'started_at')::timestamptz at time zone 'UTC')::date
      when 'workout_exercises' then (
        select (s.started_at at time zone 'UTC')::date from public.workout_sessions s
        where s.id = (v_row ->> 'session_id')::uuid)
      when 'workout_sets' then (
        select (s.started_at at time zone 'UTC')::date
        from public.workout_exercises we join public.workout_sessions s on s.id = we.session_id
        where we.id = (v_row ->> 'workout_exercise_id')::uuid)
    end;
    -- Null when a parent row is being deleted too. The parent's own trigger handles that.
    if v_day is not null then
      perform public.forget_reports((v_row ->> 'user_id')::uuid, v_day);
    end if;
  end loop;
  return null;
end;
$$;

-- Moving a custom exercise to another muscle group changes every report that contains it.
create or replace function public.forget_reports_of_exercise()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.reports where user_id = new.user_id;
  return null;
end;
$$;

revoke all on function
  public.forget_reports(uuid, date),
  public.forget_reports_of_change(),
  public.forget_reports_of_exercise()
  from public, anon, authenticated;

drop trigger if exists food_entries_forget_reports on public.food_entries;
create trigger food_entries_forget_reports
  after insert or update or delete on public.food_entries
  for each row execute function public.forget_reports_of_change();

drop trigger if exists weight_entries_forget_reports on public.weight_entries;
create trigger weight_entries_forget_reports
  after insert or update or delete on public.weight_entries
  for each row execute function public.forget_reports_of_change();

drop trigger if exists workout_sessions_forget_reports on public.workout_sessions;
create trigger workout_sessions_forget_reports
  after insert or update or delete on public.workout_sessions
  for each row execute function public.forget_reports_of_change();

drop trigger if exists workout_exercises_forget_reports on public.workout_exercises;
create trigger workout_exercises_forget_reports
  after update or delete on public.workout_exercises
  for each row execute function public.forget_reports_of_change();

drop trigger if exists workout_sets_forget_reports on public.workout_sets;
create trigger workout_sets_forget_reports
  after insert or update or delete on public.workout_sets
  for each row execute function public.forget_reports_of_change();

drop trigger if exists exercises_forget_reports on public.exercises;
create trigger exercises_forget_reports
  after update of muscle_group on public.exercises
  for each row when (new.user_id is not null and new.muscle_group is distinct from old.muscle_group)
  execute function public.forget_reports_of_exercise();

notify pgrst, 'reload schema';

commit;
