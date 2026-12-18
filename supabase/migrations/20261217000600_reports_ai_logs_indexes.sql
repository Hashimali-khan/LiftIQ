-- LiftIQ migration 06: report periods, AI usage log, remaining indexes.

begin;

-- REPORTS: the period is 'week' or 'month' everywhere ------------------------------
alter table public.reports drop constraint if exists reports_period_check;
update public.reports
set period = case period when 'weekly' then 'week' when 'monthly' then 'month' else period end
where period in ('weekly', 'monthly');
alter table public.reports add constraint reports_period_check check (period in ('week', 'month'));
-- The existing "Users view own reports" SELECT policy stays. Only the backend writes.

-- AI LOGS: backend only. RLS is on with no policies, so clients see nothing ---------
create table if not exists public.ai_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  provider text not null,
  model text not null,
  prompt_tokens integer,
  completion_tokens integer,
  latency_ms integer,
  status text not null default 'pending', -- pending | ok | fallback | <error code>
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_logs_user_created on public.ai_logs (user_id, created_at desc);
alter table public.ai_logs enable row level security;
revoke all on public.ai_logs from anon, authenticated;

-- INDEXES --------------------------------------------------------------------------
-- food_entries(user_id, eaten_on) and weight_entries(user_id, measured_on) already
-- have indexes from migration 01.
create index if not exists idx_workout_exercises_exercise on public.workout_exercises (exercise_id);
create index if not exists idx_exercises_user on public.exercises (user_id);

commit;
