-- ============================================================
-- Endfield Settlement Bank — key-only deposit admin
-- Run this once in Supabase Dashboard → SQL Editor → New query.
-- It keeps the public insert policy and adds a gated admin path.
-- ============================================================

create or replace function public.deposit_admin_authorized()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      nullif(current_setting('request.headers', true), '')::jsonb
      ->> 'x-deposit-admin'
    ) = 'EFB-DEPOSIT-KEY-460D7AB1CC1CF63EF531A59B90698B982B57B70304C75DA3',
    false
  );
$$;

revoke all on function public.deposit_admin_authorized() from public;
grant execute on function public.deposit_admin_authorized() to anon, authenticated;

-- Deposit records: anon can read/write only when the key-gate header is present.
drop policy if exists "deposits_key_admin_select" on public.deposits;
create policy "deposits_key_admin_select"
on public.deposits for select
to anon
using (public.deposit_admin_authorized());

drop policy if exists "deposits_key_admin_update" on public.deposits;
create policy "deposits_key_admin_update"
on public.deposits for update
to anon
using (public.deposit_admin_authorized())
with check (public.deposit_admin_authorized());

drop policy if exists "deposits_key_admin_delete" on public.deposits;
create policy "deposits_key_admin_delete"
on public.deposits for delete
to anon
using (public.deposit_admin_authorized());

-- Product settings: anon can update only with the same key-gate header.
drop policy if exists "settings_key_admin_update" on public.deposit_settings;
create policy "settings_key_admin_update"
on public.deposit_settings for update
to anon
using (public.deposit_admin_authorized())
with check (public.deposit_admin_authorized());

grant select, update, delete on public.deposits to anon;
grant update on public.deposit_settings to anon;

-- Done. No email/password or Supabase Auth account is used by the deposit console.
