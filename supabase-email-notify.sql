-- ============================================================
-- Endfield Settlement Bank — deposit email notifications
-- Supabase database trigger → Resend email API
--
-- 1. Create a free Resend account using the address that should
--    receive notifications, then create an API key with Sending access.
-- 2. Replace the two placeholders in the INSERT below:
--       REPLACE_WITH_RESEND_API_KEY
--       REPLACE_WITH_RECIPIENT_EMAIL
-- 3. Run this entire file in Supabase → SQL Editor.
--
-- The API key is stored in a private table (RLS on, no public grants).
-- It is never exposed to the website.
-- ============================================================

create extension if not exists pg_net;

create table if not exists public.email_settings (
  id integer primary key default 1 check (id = 1),
  resend_api_key text not null,
  recipient_email text not null,
  sender_email text not null default 'onboarding@resend.dev',
  updated_at timestamptz not null default now()
);

alter table public.email_settings enable row level security;
revoke all on public.email_settings from anon, authenticated;

insert into public.email_settings (id, resend_api_key, recipient_email, sender_email)
values (
  1,
  'REPLACE_WITH_RESEND_API_KEY',
  'REPLACE_WITH_RECIPIENT_EMAIL',
  'onboarding@resend.dev'
)
on conflict (id) do nothing;

-- If you are updating an existing installation, replace the placeholders
-- above and run the following statement instead of the INSERT:
--
-- update public.email_settings
-- set resend_api_key = 're_xxxxxxxxx',
--     recipient_email = 'your-email@example.com',
--     sender_email = 'onboarding@resend.dev',
--     updated_at = now()
-- where id = 1;

create or replace function public.notify_deposit_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.email_settings%rowtype;
  v_subject text;
  v_text text;
begin
  select * into cfg from public.email_settings where id = 1;

  if not found
     or cfg.resend_api_key is null
     or cfg.resend_api_key like 'REPLACE%'
     or cfg.recipient_email like 'REPLACE%' then
    return new;
  end if;

  v_subject := format(
    '[EFB] 活期存单 %s · %s · %s DC',
    new.certificate_id,
    new.depositor,
    new.principal
  );

  v_text := format(
    E'新的活期存单申请\n\n存单编号：%s\n存款人：%s\n结算账户：%s\n存入金额：%s DC\n周利率：%s%%\n每周预计收益：%s DC\n起息日：%s\n备注：%s\n提交时间：%s\n来源页面：%s\n\n请登录存款管理端处理：\nhttps://dlvantar.github.io/endfield-bank/deposit-admin.html',
    new.certificate_id,
    new.depositor,
    new.settlement_account,
    new.principal,
    new.weekly_rate,
    new.weekly_interest,
    to_char(new.value_date, 'YYYY.MM.DD'),
    coalesce(new.instructions, '无'),
    to_char(new.created_at at time zone 'Asia/Shanghai', 'YYYY.MM.DD HH24:MI'),
    coalesce(new.source_page, '')
  );

  begin
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || cfg.resend_api_key,
        'Content-Type', 'application/json'
      ),
      body := jsonb_build_object(
        'from', cfg.sender_email,
        'to', jsonb_build_array(cfg.recipient_email),
        'subject', v_subject,
        'text', v_text
      )
    );
  exception when others then
    -- Never block a deposit because email delivery is unavailable.
    raise warning 'deposit email notification failed: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists deposits_send_email on public.deposits;
create trigger deposits_send_email
after insert on public.deposits
for each row
execute function public.notify_deposit_email();

revoke all on function public.notify_deposit_email() from public;

-- Notes:
-- • Resend's onboarding@resend.dev test sender can only send to the email
--   address registered on the Resend account. For another recipient, verify
--   a domain in Resend and change sender_email to that domain.
-- • The public form no longer calls Web3Forms. It only writes to Supabase.
-- • If pg_net is not enabled, turn it on in Database → Extensions.
