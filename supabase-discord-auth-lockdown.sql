-- ============================================================
-- Discord auth, step 2 of 2: ENFORCEMENT
--
-- Run after the Discord-gated frontend is deployed and step 1 has
-- completed. This creates identity triggers, removes anonymous inserts,
-- and installs authenticated-only RLS.
-- ============================================================

-- ------------------------------------------------------------
-- 3. Copy the authenticated Discord identity onto each new application.
--    The public form cannot choose a different Discord identity.
-- ------------------------------------------------------------
create or replace function public.apply_discord_application_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profile public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Discord login required' using errcode = '42501';
  end if;

  if new.user_id is null then
    new.user_id := auth.uid();
  end if;

  if new.user_id <> auth.uid() then
    raise exception 'Application identity does not match the logged-in Discord account'
      using errcode = '42501';
  end if;

  select * into profile
  from public.profiles
  where id = auth.uid();

  if not found or profile.discord_id is null or profile.discord_id = '' then
    raise exception 'Discord profile is not ready; sign out and sign in again'
      using errcode = '42501';
  end if;

  new.discord_id := profile.discord_id;
  new.discord_username := profile.discord_username;
  new.discord_avatar_url := profile.discord_avatar_url;
  return new;
end;
$$;

drop trigger if exists deposits_enforce_discord on public.deposits;
create trigger deposits_enforce_discord
before insert on public.deposits
for each row execute function public.apply_discord_application_identity();

drop trigger if exists loan_enforce_discord on public.loan_applications;
create trigger loan_enforce_discord
before insert on public.loan_applications
for each row execute function public.apply_discord_application_identity();

-- ------------------------------------------------------------
-- 4. Remove anonymous inserts and legacy authenticated-wide policies.
--    The custom admin session still uses the anon + x-admin-session
--    policies; those are intentionally left untouched.
-- ------------------------------------------------------------
drop policy if exists "deposits_public_submit" on public.deposits;
drop policy if exists "loan_public_insert" on public.loan_applications;

-- Legacy policies created before the custom admin session; any
-- authenticated Discord user must not be able to read/modify all rows.
drop policy if exists "deposits_admin_read" on public.deposits;
drop policy if exists "deposits_admin_update" on public.deposits;
drop policy if exists "deposits_admin_delete" on public.deposits;
drop policy if exists "settings_admin_update" on public.deposit_settings;

revoke insert on public.deposits from anon;
revoke insert on public.loan_applications from anon;

revoke select, update, delete on public.deposits from authenticated;
revoke update on public.deposit_settings from authenticated;

grant insert on public.deposits to authenticated;
grant insert on public.loan_applications to authenticated;

drop policy if exists "deposits_discord_insert" on public.deposits;
create policy "deposits_discord_insert"
on public.deposits for insert
to authenticated
with check (auth.uid() = user_id and status = 'submitted');

drop policy if exists "loan_discord_insert" on public.loan_applications;
create policy "loan_discord_insert"
on public.loan_applications for insert
to authenticated
with check (auth.uid() = user_id and status = 'submitted');

-- No authenticated-wide read policies are added. Applicants cannot
-- enumerate other people's deposits or loan applications. The admin
-- continues to use public.admin_session_valid() as anon.

-- Optional verification after running:
-- select tablename, policyname, roles, cmd
-- from pg_policies
-- where schemaname = 'public'
--   and tablename in ('deposits','loan_applications','profiles')
-- order by tablename, policyname;
