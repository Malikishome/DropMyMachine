-- Run this manually in the Supabase SQL editor (Dashboard > SQL Editor), same
-- as 002-007. Listing photo uploads (build-plan item 31b): the backend writes to
-- the listing-photos bucket with the caller's own JWT, so these policies let a
-- signed-in user touch only objects under a folder named after their own id
-- (<user_id>/<listing_id>.jpg). Reads need no policy: the bucket is public.
-- RLS on the app tables stays off for now (build-plan item 25).

drop policy if exists "listing photos insert own" on storage.objects;
create policy "listing photos insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Replacing a photo in place (upsert) needs select and update as well.
drop policy if exists "listing photos select own" on storage.objects;
create policy "listing photos select own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "listing photos update own" on storage.objects;
create policy "listing photos update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "listing photos delete own" on storage.objects;
create policy "listing photos delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
