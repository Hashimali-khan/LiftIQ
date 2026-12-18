-- LiftIQ migration 07: real workout tracking.
-- Every multi-row write is one function call, so it is saved completely or not at all.
-- Functions are SECURITY INVOKER (RLS applies) unless noted. Safe to run again.

begin;

-- How many set rows to offer. Copied from the template, so a workout can be resumed
-- on another device. Logged sets are the rows in workout_sets, never this number.
alter table public.workout_exercises
  add column if not exists target_sets integer not null default 3;
alter table public.workout_exercises drop constraint if exists workout_exercises_target_sets_check;
alter table public.workout_exercises add constraint workout_exercises_target_sets_check
  check (target_sets between 1 and 20);

comment on column public.workout_sessions.tonnage_kg is
  'Not used. Volume is always computed from workout_sets, because past sets can be edited.';
comment on column public.workout_sessions.duration_minutes is
  'Not used. Duration is ended_at - started_at.';

-- OWNERSHIP: a child row must hang off the caller's own parent row. ---------------------
drop policy if exists "Manage own workout exercises" on public.workout_exercises;
create policy "Manage own workout exercises"
  on public.workout_exercises for all
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_sessions s
                where s.id = session_id and s.user_id = (select auth.uid()))
    -- RLS on exercises limits this to presets and the caller's own.
    and exists (select 1 from public.exercises e where e.id = exercise_id)
  );

drop policy if exists "Manage own workout sets" on public.workout_sets;
create policy "Manage own workout sets"
  on public.workout_sets for all
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_exercises we
                where we.id = workout_exercise_id and we.user_id = (select auth.uid()))
  );

-- EXERCISE NAMES: the unique indexes compare presets with presets and custom with custom.
-- This also stops a custom exercise from repeating a preset. --------------------------------
create or replace function public.check_custom_exercise_name()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.name := trim(new.name);
  if new.user_id is not null
     and (tg_op = 'INSERT' or lower(new.name) <> lower(old.name))
     and exists (select 1 from public.exercises e
                 where e.user_id is null and lower(e.name) = lower(new.name)) then
    raise exception 'An exercise with this name already exists' using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists check_custom_exercise_name on public.exercises;
create trigger check_custom_exercise_name
  before insert or update of name on public.exercises
  for each row execute function public.check_custom_exercise_name();

-- START: empty, or with a template's exercises and set counts (never weights). ----------------
-- A second open session fails on unique_active_session_per_user (23505).
create or replace function public.start_workout(p_name text, p_template_id uuid default null)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_session_id uuid;
  v_name text := trim(p_name);
begin
  if p_template_id is not null then
    select t.name into v_name from public.workout_templates t
    where t.id = p_template_id and t.user_id = auth.uid();
    if not found then
      raise exception 'Template not found' using errcode = 'P0002';
    end if;
  end if;

  insert into public.workout_sessions (user_id, name, template_id)
  values (auth.uid(), v_name, p_template_id)
  returning id into v_session_id;

  insert into public.workout_exercises (session_id, user_id, exercise_id, position, target_sets)
  select v_session_id, auth.uid(), te.exercise_id, te.position, te.target_sets
  from public.template_exercises te
  where te.template_id = p_template_id and te.user_id = auth.uid();

  return v_session_id;
end;
$$;

-- FINISH: safe to call again after a lost response. A session that was left open for more
-- than 3 hours ends at its last logged set, so its duration stays believable.
create or replace function public.finish_workout(p_session_id uuid)
returns timestamptz
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_started_at timestamptz;
  v_ended_at timestamptz;
  v_last_activity timestamptz;
begin
  select s.started_at, s.ended_at into v_started_at, v_ended_at
  from public.workout_sessions s
  where s.id = p_session_id and s.user_id = auth.uid()
  for update;
  if not found then
    raise exception 'Workout not found' using errcode = 'P0002';
  end if;
  if v_ended_at is not null then
    return v_ended_at;
  end if;

  select greatest(v_started_at, max(ws.completed_at)) into v_last_activity
  from public.workout_sets ws
  join public.workout_exercises we on we.id = ws.workout_exercise_id
  where we.session_id = p_session_id and ws.user_id = auth.uid();

  v_ended_at := case when v_last_activity < now() - interval '3 hours' then v_last_activity else now() end;
  update public.workout_sessions set ended_at = v_ended_at
  where id = p_session_id and user_id = auth.uid();
  return v_ended_at;
end;
$$;

-- p_ids: every workout_exercises id of the session, in the new order.
create or replace function public.reorder_workout_exercises(p_session_id uuid, p_ids uuid[])
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select array_agg(we.id order by we.id) from public.workout_exercises we
      where we.session_id = p_session_id and we.user_id = auth.uid())
     is distinct from (select array_agg(i order by i) from unnest(p_ids) i) then
    raise exception 'The exercise list has changed. Please try again.' using errcode = 'P0002';
  end if;
  update public.workout_exercises we set position = o.n - 1
  from unnest(p_ids) with ordinality as o(id, n)
  where we.id = o.id and we.user_id = auth.uid();
end;
$$;

-- Creates or replaces a template. The browser makes the id, so a retry cannot create a copy.
-- p_exercises: [{"exercise_id": uuid, "target_sets": int}, ...] in order.
create or replace function public.save_template(p_id uuid, p_name text, p_exercises jsonb)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  insert into public.workout_templates (id, user_id, name)
  values (p_id, auth.uid(), trim(p_name))
  on conflict (id) do update set name = excluded.name;

  delete from public.template_exercises where template_id = p_id and user_id = auth.uid();

  insert into public.template_exercises (template_id, user_id, exercise_id, position, target_sets)
  select p_id, auth.uid(), e.id, item.n - 1, (item.value ->> 'target_sets')::integer
  from jsonb_array_elements(p_exercises) with ordinality as item(value, n)
  join public.exercises e on e.id = (item.value ->> 'exercise_id')::uuid
    and (e.user_id is null or e.user_id = auth.uid());
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_exercises) then
    raise exception 'Exercise not found' using errcode = 'P0002';
  end if;
end;
$$;

-- PRE-FILL: for each exercise, the sets of the last finished workout that contains it. ---------
create or replace function public.last_exercise_sets(p_exercise_ids uuid[])
returns table (
  exercise_id uuid, started_at timestamptz, set_number integer,
  weight_kg numeric, reps integer, rir integer, is_warmup boolean
)
language sql
stable
set search_path = public, pg_temp
as $$
  with last_session as (
    select distinct on (we.exercise_id) we.exercise_id, s.id as session_id, s.started_at
    from public.workout_exercises we
    join public.workout_sessions s on s.id = we.session_id
    where we.user_id = auth.uid()
      and we.exercise_id = any (p_exercise_ids)
      and s.ended_at is not null
      and exists (select 1 from public.workout_sets ws where ws.workout_exercise_id = we.id)
    order by we.exercise_id, s.started_at desc, s.id
  )
  select l.exercise_id, l.started_at, ws.set_number, ws.weight_kg, ws.reps, ws.rir, coalesce(ws.is_warmup, false)
  from last_session l
  join public.workout_exercises we on we.session_id = l.session_id and we.exercise_id = l.exercise_id
  join public.workout_sets ws on ws.workout_exercise_id = we.id
  where ws.user_id = auth.uid()
  order by l.exercise_id, we.position, ws.set_number, ws.completed_at;
$$;

-- PR ENGINE. Changes from migration 05:
--   * saving an existing set keeps its completed_at and compares it only with earlier sets,
--     so a past set can be corrected without moving it to today
--   * the parent row is locked, so two sets ticked at the same moment cannot both be
--     the "first" set
-- Flags already stored on later sets are still not recalculated.
-- SECURITY DEFINER, so every statement checks the owner itself.
create or replace function public.log_workout_set(
  p_id uuid,
  p_workout_exercise_id uuid,
  p_user_id uuid,
  p_set_number integer,
  p_weight_kg numeric,
  p_reps integer,
  p_rir integer default null,
  p_is_warmup boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_exercise_id uuid;
  v_logged_at timestamptz;
  v_e1rm numeric;
  v_prev_max_weight numeric;
  v_prev_max_e1rm numeric;
  v_is_pr_weight boolean := false;
  v_is_pr_e1rm boolean := false;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Unauthorized access' using errcode = '42501';
  end if;

  select exercise_id into v_exercise_id
  from public.workout_exercises
  where id = p_workout_exercise_id and user_id = p_user_id
  for update;

  if v_exercise_id is null then
    raise exception 'Parent workout exercise not found or access denied' using errcode = 'P0002';
  end if;

  -- Null for a new set.
  select completed_at into v_logged_at
  from public.workout_sets where id = p_id and user_id = p_user_id;

  -- Epley estimated one-rep max: weight * (1 + reps / 30)
  v_e1rm := round(p_weight_kg * (1.0 + (p_reps::numeric / 30.0)), 2);

  if not coalesce(p_is_warmup, false) then
    -- Both values are NULL when there is no earlier working set.
    select max(ws.weight_kg),
           max(round(ws.weight_kg * (1.0 + (ws.reps::numeric / 30.0)), 2))
    into v_prev_max_weight, v_prev_max_e1rm
    from public.workout_sets ws
    join public.workout_exercises we on ws.workout_exercise_id = we.id
    where we.exercise_id = v_exercise_id
      and ws.user_id = p_user_id
      and ws.is_warmup is not true
      and ws.id <> p_id
      and (v_logged_at is null or ws.completed_at < v_logged_at);

    v_is_pr_weight := v_prev_max_weight is null or p_weight_kg > v_prev_max_weight;
    v_is_pr_e1rm := v_prev_max_e1rm is null or v_e1rm > v_prev_max_e1rm;
  end if;

  insert into public.workout_sets as existing (
    id, workout_exercise_id, user_id, set_number, weight_kg, reps, rir,
    is_warmup, is_pr_weight, is_pr_e1rm, completed_at
  ) values (
    p_id, p_workout_exercise_id, p_user_id, p_set_number, p_weight_kg, p_reps, p_rir,
    coalesce(p_is_warmup, false), v_is_pr_weight, v_is_pr_e1rm, clock_timestamp()
  )
  on conflict (id) do update set
    set_number = excluded.set_number,
    weight_kg = excluded.weight_kg,
    reps = excluded.reps,
    rir = excluded.rir,
    is_warmup = excluded.is_warmup,
    is_pr_weight = excluded.is_pr_weight,
    is_pr_e1rm = excluded.is_pr_e1rm
  where existing.user_id = p_user_id
    and existing.workout_exercise_id = p_workout_exercise_id;

  if not found then
    raise exception 'Set not found or access denied' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'id', p_id,
    'e1rm', v_e1rm,
    'is_pr_weight', v_is_pr_weight,
    'is_pr_e1rm', v_is_pr_e1rm
  );
end;
$$;

revoke all on function
  public.start_workout(text, uuid),
  public.finish_workout(uuid),
  public.reorder_workout_exercises(uuid, uuid[]),
  public.save_template(uuid, text, jsonb),
  public.last_exercise_sets(uuid[]),
  public.log_workout_set(uuid, uuid, uuid, integer, numeric, integer, integer, boolean)
  from public, anon;
grant execute on function
  public.start_workout(text, uuid),
  public.finish_workout(uuid),
  public.reorder_workout_exercises(uuid, uuid[]),
  public.save_template(uuid, text, jsonb),
  public.last_exercise_sets(uuid[]),
  public.log_workout_set(uuid, uuid, uuid, integer, numeric, integer, integer, boolean)
  to authenticated;

-- Makes the new functions visible to the REST API at once.
notify pgrst, 'reload schema';

commit;
