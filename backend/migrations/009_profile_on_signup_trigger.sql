-- Run this manually in the Supabase SQL editor (Dashboard > SQL Editor), same
-- as 001-008. Creates the profiles row inside the same transaction as the
-- auth.users insert, so a failed profile write rolls back the signup instead of
-- leaving an orphaned auth user (finding F-07). POST /api/auth/signup passes
-- role and full_name as user metadata and no longer inserts into profiles.
--
-- Anyone can call Supabase Auth signup directly with arbitrary metadata, so the
-- trigger accepts only operator and location_owner and raises otherwise (the
-- signup rolls back). Admin stays manual-grant only. Keep the list in sync with
-- VALID_ROLES in backend/routes/authRoutes.js (backend/test/signupProfile.test.js
-- checks this).
--
-- Deploy order: run this first, then deploy the backend change. Between the two
-- steps the old backend insert and this trigger would both write the row.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  signup_role text := new.raw_user_meta_data ->> 'role';
begin
  if signup_role is null or signup_role not in ('operator', 'location_owner') then
    raise exception 'Invalid role for signup';
  end if;

  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    signup_role,
    new.raw_user_meta_data ->> 'full_name'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
