-- LiftIQ migration 04: fiber on food entries, and water logging.

begin;

alter table public.food_entries
  add column if not exists fiber_g numeric(5,1) not null default 0 check (fiber_g >= 0);
alter table public.food_entries
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists food_entries_set_updated_at on public.food_entries;
create trigger food_entries_set_updated_at
  before update on public.food_entries
  for each row execute function public.set_updated_at();

create table if not exists public.water_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  drank_on date not null, -- the user's LOCAL date, always sent by the client
  ml integer not null check (ml > 0 and ml <= 5000),
  created_at timestamptz not null default now()
);

create index if not exists idx_water_entries_user_date
  on public.water_entries (user_id, drank_on);

alter table public.water_entries enable row level security;
drop policy if exists "Manage own water entries" on public.water_entries;
create policy "Manage own water entries"
  on public.water_entries for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.water_entries from anon;
grant select, insert, update, delete on public.water_entries to authenticated;

commit;
