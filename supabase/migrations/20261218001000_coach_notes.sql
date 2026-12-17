-- LiftIQ migration 10: the coach's notes.
--
-- The backend calculates every suggestion and plateau again on each request. Only the sentence
-- the AI wrote about it is kept here, once per exercise and day, so that opening a page does
-- not ask the AI again. It deletes nothing and is safe to run more than once.

begin;

create table if not exists public.coach_notes (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('overload', 'plateau')),
  subject text not null,      -- an exercise id, or 'weight'
  day date not null,          -- the user's local day
  facts_hash text not null,   -- the numbers the note was written for; other numbers need a new note
  note text not null check (char_length(note) between 1 and 1000),
  source text not null check (source in ('ai', 'rule')),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, subject)
);

-- Backend only. RLS is on with no policies, so clients see nothing.
alter table public.coach_notes enable row level security;
revoke all on public.coach_notes from anon, authenticated;

commit;
