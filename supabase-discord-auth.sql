-- ============================================================
-- Discord account authentication for deposits and loans
--
-- Run this after:
--   1. Discord OAuth provider is enabled in Supabase Auth.
--   2. "Allow new users to sign up" is enabled in Supabase Auth.
--   3. The frontend has been deployed with discordAuthRequired: true.
--
-- Existing deposits and loan applications are preserved. Their new
-- Discord columns remain NULL and are shown as legacy records.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Identity columns. Existing rows stay valid (NULL).
-- ------------------------------------------------------------
alter table public.deposits
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists discord_id text,
  add column if not exists discord_username text,
  add column if not exists discord_avatar_url text;

alter table public.loan_applications
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists discord_id text,
  add column if not exists discord_username text,
  add column if not exists discord_avatar_url text;

create index if not exists deposits_user_id_idx on public.deposits (user_id);
create index if not exists deposits_discord_id_idx on public.deposits (discord_id);
create index if not exists loan_applications_user_id_idx on public.loan_applications (user_id);
create index if not exists loan_applications_discord_id_idx on public.loan_applications (discord_id);

-- ------------------------------------------------------------
-- 2. One profile per Supabase Auth user, sourced from Discord.
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  discord_id text unique,
  discord_username text,
  discord_avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_self_select" on public.profiles;
create policy "profiles_self_select"
on public.profiles for select
to authenticated
using (auth.uid() = id);

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update"
on public.profiles for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

grant select, update on public.profiles to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_discord_id text;
  v_username text;
  v_avatar text;
begin
  -- provider_id is the stable Discord snowflake. Do not use an email
  -- user's auth UUID as a Discord ID, so only trust sub for Discord.
  v_discord_id := nullif(coalesce(
    meta->>'provider_id',
    case when lower(coalesce(meta->>'provider', '')) = 'discord'
      then meta->>'sub' end
  ), '');

  v_username := nullif(coalesce(
    meta->>'preferred_username',
    meta->>'user_name',
    meta->>'full_name',
    meta->>'name'
  ), '');

  v_avatar := nullif(meta->>'avatar_url', '');

  insert into public.profiles (id, discord_id, discord_username, discord_avatar_url, updated_at)
  values (new.id, v_discord_id, v_username, v_avatar, now())
  on conflict (id) do update
    set discord_id = coalesce(excluded.discord_id, public.profiles.discord_id),
        discord_username = coalesce(excluded.discord_username, public.profiles.discord_username),
        discord_avatar_url = coalesce(excluded.discord_avatar_url, public.profiles.discord_avatar_url),
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Backfill profiles for Discord auth users created before this migration.
insert into public.profiles (id, discord_id, discord_username, discord_avatar_url, updated_at)
select
  u.id,
  nullif(coalesce(
    u.raw_user_meta_data->>'provider_id',
    case when lower(coalesce(u.raw_user_meta_data->>'provider', '')) = 'discord'
      then u.raw_user_meta_data->>'sub' end
  ), ''),
  nullif(coalesce(
    u.raw_user_meta_data->>'preferred_username',
    u.raw_user_meta_data->>'user_name',
    u.raw_user_meta_data->>'full_name',
    u.raw_user_meta_data->>'name'
  ), ''),
  nullif(u.raw_user_meta_data->>'avatar_url', ''),
  now()
from auth.users u
where coalesce(
  u.raw_user_meta_data->>'provider_id',
  case when lower(coalesce(u.raw_user_meta_data->>'provider', '')) = 'discord'
    then u.raw_user_meta_data->>'sub' end
) is not null
on conflict (id) do update
  set discord_id = coalesce(excluded.discord_id, public.profiles.discord_id),
      discord_username = coalesce(excluded.discord_username, public.profiles.discord_username),
      discord_avatar_url = coalesce(excluded.discord_avatar_url, public.profiles.discord_avatar_url),
      updated_at = now();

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
