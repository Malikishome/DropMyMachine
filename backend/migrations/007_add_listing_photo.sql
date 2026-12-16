-- Run this manually in the Supabase SQL editor (Dashboard > SQL Editor), same
-- as 002-006. Listing photos (build-plan item 31a): the column that holds a
-- photo's public URL, and the public bucket the images live in. RLS stays off
-- for now (build-plan item 25).

alter table public.listings add column if not exists photo_url text;

-- Public so a stored image loads from its URL without a policy. Writes are added
-- with the upload endpoint (build-plan item 31b).
insert into storage.buckets (id, name, public)
values ('listing-photos', 'listing-photos', true)
on conflict (id) do nothing;
