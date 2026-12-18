-- LiftIQ migration 05: favourites, templates, one active session, and a fixed PR engine.

begin;

-- FAVOURITE EXERCISES ----------------------------------------------------------
create table if not exists public.favorite_exercises (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);
alter table public.favorite_exercises enable row level security;
drop policy if exists "Manage own favourite exercises" on public.favorite_exercises;
create policy "Manage own favourite exercises"
  on public.favorite_exercises for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- WORKOUT TEMPLATES ------------------------------------------------------------
create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create index if not exists idx_workout_templates_user
  on public.workout_templates (user_id, created_at desc);
alter table public.workout_templates enable row level security;
drop policy if exists "Manage own workout templates" on public.workout_templates;
create policy "Manage own workout templates"
  on public.workout_templates for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- user_id is denormalised here, as in workout_exercises and workout_sets.
create table if not exists public.template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  position integer not null default 0 check (position >= 0),
  target_sets integer not null default 3 check (target_sets between 1 and 20)
);
create index if not exists idx_template_exercises_template
  on public.template_exercises (template_id, position);
alter table public.template_exercises enable row level security;
drop policy if exists "Manage own template exercises" on public.template_exercises;
create policy "Manage own template exercises"
  on public.template_exercises for all
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.workout_templates t
      where t.id = template_id and t.user_id = (select auth.uid())
    )
  );

revoke all on public.favorite_exercises, public.workout_templates, public.template_exercises from anon;
grant select, insert, update, delete
  on public.favorite_exercises, public.workout_templates, public.template_exercises
  to authenticated;

-- WORKOUT SESSIONS: one active session per user ----------------------------------
alter table public.workout_sessions
  add column if not exists template_id uuid references public.workout_templates(id) on delete set null;

-- Abandoned sessions would break the unique index. Keep each user's newest open
-- session and close the older ones at their last logged set. Nothing is deleted.
update public.workout_sessions s
set ended_at = coalesce(
  (select max(ws.completed_at)
     from public.workout_sets ws
     join public.workout_exercises we on we.id = ws.workout_exercise_id
    where we.session_id = s.id),
  s.started_at)
where s.ended_at is null
  and exists (
    select 1 from public.workout_sessions newer
    where newer.user_id = s.user_id
      and newer.ended_at is null
      and (newer.started_at, newer.id) > (s.started_at, s.id)
  );

create unique index if not exists unique_active_session_per_user
  on public.workout_sessions (user_id) where ended_at is null;

-- WORKOUT SETS -------------------------------------------------------------------
alter table public.workout_sets alter column rir drop not null;
alter table public.workout_sets alter column rir drop default;

-- PR ENGINE -----------------------------------------------------------------------
-- Changes from version 1:
--   * the first working set of an exercise is a PR
--   * rir may be null (warm-ups)
--   * a set id that belongs to someone else can no longer be overwritten
--     (this function is SECURITY DEFINER, so RLS does not protect the upsert)
--
-- Unticking a set is a plain DELETE on workout_sets, protected by RLS. Deleting a
-- set does not recalculate PR flags already stored on later sets.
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
  where id = p_workout_exercise_id and user_id = p_user_id;

  if v_exercise_id is null then
    raise exception 'Parent workout exercise not found or access denied' using errcode = 'P0002';
  end if;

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
      and ws.id <> p_id;

    v_is_pr_weight := v_prev_max_weight is null or p_weight_kg > v_prev_max_weight;
    v_is_pr_e1rm := v_prev_max_e1rm is null or v_e1rm > v_prev_max_e1rm;
  end if;

  insert into public.workout_sets as existing (
    id, workout_exercise_id, user_id, set_number, weight_kg, reps, rir,
    is_warmup, is_pr_weight, is_pr_e1rm, completed_at
  ) values (
    p_id, p_workout_exercise_id, p_user_id, p_set_number, p_weight_kg, p_reps, p_rir,
    coalesce(p_is_warmup, false), v_is_pr_weight, v_is_pr_e1rm, now()
  )
  on conflict (id) do update set
    set_number = excluded.set_number,
    weight_kg = excluded.weight_kg,
    reps = excluded.reps,
    rir = excluded.rir,
    is_warmup = excluded.is_warmup,
    is_pr_weight = excluded.is_pr_weight,
    is_pr_e1rm = excluded.is_pr_e1rm,
    completed_at = now()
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

revoke all on function public.log_workout_set(uuid, uuid, uuid, integer, numeric, integer, integer, boolean) from public, anon;
grant execute on function public.log_workout_set(uuid, uuid, uuid, integer, numeric, integer, integer, boolean) to authenticated;

commit;
