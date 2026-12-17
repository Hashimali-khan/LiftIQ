-- LiftIQ migration 08: remembers when each nutrition plan was active.
--
-- An older plan can be activated again, so is_active and created_at cannot tell which
-- target applied on a past day. A trigger writes the log, so it can never disagree with
-- nutrition_plans. Safe to run more than once. Deletes nothing.

begin;

create table if not exists public.nutrition_plan_activations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.nutrition_plans(id) on delete cascade,
  activated_at timestamptz not null default now()
);

create index if not exists idx_plan_activations_user_time
  on public.nutrition_plan_activations (user_id, activated_at desc, id desc);
create index if not exists idx_plan_activations_plan
  on public.nutrition_plan_activations (plan_id);

alter table public.nutrition_plan_activations enable row level security;
drop policy if exists "Users view own plan activations" on public.nutrition_plan_activations;
create policy "Users view own plan activations"
  on public.nutrition_plan_activations for select
  using ((select auth.uid()) = user_id);

revoke all on public.nutrition_plan_activations from anon, authenticated;
grant select on public.nutrition_plan_activations to authenticated;

create or replace function public.log_plan_activation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' or not old.is_active then
    insert into public.nutrition_plan_activations (user_id, plan_id) values (new.user_id, new.id);
  end if;
  return null;
end;
$$;

revoke all on function public.log_plan_activation() from public, anon, authenticated;

drop trigger if exists nutrition_plans_log_activation on public.nutrition_plans;
create trigger nutrition_plans_log_activation
  after insert or update of is_active on public.nutrition_plans
  for each row when (new.is_active) execute function public.log_plan_activation();

-- Plans saved before this migration: every plan became active when it was created.
insert into public.nutrition_plan_activations (user_id, plan_id, activated_at)
select p.user_id, p.id, p.created_at
from public.nutrition_plans p
where not exists (select 1 from public.nutrition_plan_activations a where a.plan_id = p.id)
order by p.created_at;

-- If an older plan was activated again before this migration, the exact time is unknown: use now.
insert into public.nutrition_plan_activations (user_id, plan_id)
select p.user_id, p.id
from public.nutrition_plans p
where p.is_active
  and p.id is distinct from (
    select a.plan_id from public.nutrition_plan_activations a
    where a.user_id = p.user_id
    order by a.activated_at desc, a.id desc
    limit 1
  );

commit;
