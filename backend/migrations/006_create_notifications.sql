-- Run this manually in the Supabase SQL editor (Dashboard > SQL Editor), same
-- as 002-005. In-app notifications (build-plan item 14): one row per event a
-- user should see in the bell. RLS stays off for now (build-plan item 25).

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint notifications_type_check
    check (type in ('new_match', 'request_accepted', 'new_message'))
);

-- Serves the list query: one user's rows, unread first, newest first.
create index if not exists notifications_user_read_created_idx
  on public.notifications (user_id, read, created_at desc);

-- Tables created in the dashboard get RLS enabled by default, which blocks the
-- anon-key writes the API makes. Every other table runs with RLS off during
-- development; build-plan item 25 turns it on everywhere before launch.
alter table public.notifications disable row level security;
