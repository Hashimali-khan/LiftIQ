-- LiftIQ migration 03: profile goals and preferences, and saved nutrition plans.

begin;

-- PROFILES -------------------------------------------------------------------
alter table public.profiles add column if not exists goal text;
alter table public.profiles add column if not exists pace_kg_per_week numeric(3,2);
alter table public.profiles add column if not exists onboarded_at timestamptz;
alter table public.profiles add column if not exists rest_seconds_default integer not null default 90;
alter table public.profiles add column if not exists plate_step_kg numeric(4,2) not null default 2.5;

-- Map older free-text activity levels before constraining them.
update public.profiles
set activity_level = case
    when lower(trim(activity_level)) in ('sedentary', 'light', 'moderate', 'very', 'extra') then lower(trim(activity_level))
    when lower(trim(activity_level)) in ('lightly_active', 'lightly active') then 'light'
    when lower(trim(activity_level)) in ('active', 'very_active', 'very active') then 'very'
    when lower(trim(activity_level)) in ('extra_active', 'extra active', 'athlete') then 'extra'
    else 'moderate'
  end
where activity_level is not null
  and activity_level not in ('sedentary', 'light', 'moderate', 'very', 'extra');

alter table public.profiles drop constraint if exists profiles_goal_check;
alter table public.profiles add constraint profiles_goal_check
  check (goal in ('fat_loss', 'muscle_gain', 'maintain', 'recomp'));
alter table public.profiles drop constraint if exists profiles_pace_check;
alter table public.profiles add constraint profiles_pace_check
  check (pace_kg_per_week between 0 and 1);
alter table public.profiles drop constraint if exists profiles_activity_level_check;
alter table public.profiles add constraint profiles_activity_level_check
  check (activity_level in ('sedentary', 'light', 'moderate', 'very', 'extra'));
alter table public.profiles drop constraint if exists profiles_rest_seconds_check;
alter table public.profiles add constraint profiles_rest_seconds_check
  check (rest_seconds_default between 0 and 900);
alter table public.profiles drop constraint if exists profiles_plate_step_check;
alter table public.profiles add constraint profiles_plate_step_check
  check (plate_step_kg > 0 and plate_step_kg <= 25);

comment on column public.profiles.calorie_target is 'Deprecated: use the active row in nutrition_plans.';
comment on column public.profiles.protein_target_g is 'Deprecated: use the active row in nutrition_plans.';

-- NUTRITION PLANS (written only by the backend) --------------------------------
create table if not exists public.nutrition_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal text not null check (goal in ('fat_loss', 'muscle_gain', 'maintain', 'recomp')),
  pace_kg_per_week numeric(3,2) not null default 0 check (pace_kg_per_week between 0 and 1),
  bmr integer not null check (bmr > 0),
  tdee integer not null check (tdee > 0),
  calories integer not null check (calories > 0),
  protein_g integer not null check (protein_g >= 0),
  carbs_g integer not null check (carbs_g >= 0),
  fat_g integer not null check (fat_g >= 0),
  fiber_g integer not null check (fiber_g >= 0),
  explanation text not null default '',
  tips jsonb not null default '[]'::jsonb check (jsonb_typeof(tips) = 'array'),
  source text not null check (source in ('ai', 'baseline')),
  inputs_snapshot jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists unique_active_plan_per_user
  on public.nutrition_plans (user_id) where is_active;
create index if not exists idx_nutrition_plans_user_created
  on public.nutrition_plans (user_id, created_at desc);

alter table public.nutrition_plans enable row level security;
drop policy if exists "Users view own nutrition plans" on public.nutrition_plans;
create policy "Users view own nutrition plans"
  on public.nutrition_plans for select
  using ((select auth.uid()) = user_id);

revoke all on public.nutrition_plans from anon, authenticated;
grant select on public.nutrition_plans to authenticated;

commit;
