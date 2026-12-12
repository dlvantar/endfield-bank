-- ============================================================
-- Discord auth, step 1 of 2: SAFE PREPARATION
--
-- This step only adds nullable columns, profiles, and the auth-user
-- profile trigger. It does NOT change insert policies or create the
-- application identity triggers, so the current public forms keep
-- working. Run this before deploying the Discord-gated frontend.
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

