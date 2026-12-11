-- ============================================================
-- Loan applications: Supabase storage + Resend notification
-- Run in Supabase → SQL Editor after the secure-key setup.
-- Reuses the private email_settings table and pg_net from the
-- deposit notification setup.
-- ============================================================

create table if not exists public.loan_applications (
  id uuid primary key default gen_random_uuid(),
  application_id text not null unique check (char_length(application_id) between 6 and 40),
  applicant text not null check (char_length(applicant) between 2 and 80),
  company text,
  amount numeric(14,2) not null check (amount > 0),
  term_weeks integer not null check (term_weeks between 1 and 52),
  weekly_rate numeric(8,5) not null check (weekly_rate >= 0 and weekly_rate <= 1),
  estimated_interest numeric(14,2) not null check (estimated_interest >= 0),
  total_repayment numeric(14,2) not null check (total_repayment > 0),
  credit_usage_pct numeric(7,2),
  purpose text check (purpose is null or char_length(purpose) <= 500),
  source_page text,
  status text not null default 'submitted' check (status in ('submitted', 'reviewing', 'approved', 'declined', 'funded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists loan_applications_created_at_idx on public.loan_applications (created_at desc);
create index if not exists loan_applications_status_idx on public.loan_applications (status);

alter table public.loan_applications enable row level security;

-- Public form may insert only a new, unprocessed application.
drop policy if exists "loan_public_insert" on public.loan_applications;
create policy "loan_public_insert"
on public.loan_applications for insert
to anon, authenticated
with check (status = 'submitted');

-- The deposit admin session can also read/update loan records later.
drop policy if exists "loans_admin_select" on public.loan_applications;
create policy "loans_admin_select"
on public.loan_applications for select
to anon
using (public.admin_session_valid());

drop policy if exists "loans_admin_update" on public.loan_applications;
create policy "loans_admin_update"
on public.loan_applications for update
to anon
using (public.admin_session_valid())
with check (public.admin_session_valid());

drop policy if exists "loans_admin_delete" on public.loan_applications;
create policy "loans_admin_delete"
on public.loan_applications for delete
to anon
using (public.admin_session_valid());

grant insert on public.loan_applications to anon, authenticated;
grant select, update, delete on public.loan_applications to anon;

-- Force public inserts into a submitted state and server timestamps.
create or replace function public.prepare_loan_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.status := 'submitted';
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists loan_prepare_insert on public.loan_applications;
create trigger loan_prepare_insert
before insert on public.loan_applications
for each row execute function public.prepare_loan_application();

create or replace function public.touch_loan_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists loan_touch_updated_at on public.loan_applications;
create trigger loan_touch_updated_at
before update on public.loan_applications
for each row execute function public.touch_loan_updated_at();

-- Send a notification through the same private Resend configuration.
create or replace function public.notify_loan_application_email()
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
    '[EFB] 借款申请 %s · %s · %s DC',
    new.application_id,
    new.applicant,
    new.amount
  );

  v_text := format(
    E'新的借款申请\n\n申请编号：%s\n申请人：%s\n公司/联合体：%s\n申请金额：%s DC\n借款期限：%s 周\n周利率：%s%%\n预计总还款：%s DC\n额度占用：%s%%\n资金用途：%s\n提交时间：%s\n来源页面：%s\n\n请登录管理端处理。',
    new.application_id,
    new.applicant,
    coalesce(nullif(new.company, ''), '无'),
    new.amount,
    new.term_weeks,
    to_char(new.weekly_rate * 100, 'FM990.00'),
    new.total_repayment,
    coalesce(new.credit_usage_pct, 0),
    coalesce(new.purpose, '无'),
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
    raise warning 'loan email notification failed: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists loan_send_email on public.loan_applications;
create trigger loan_send_email
after insert on public.loan_applications
for each row execute function public.notify_loan_application_email();

revoke all on function public.notify_loan_application_email() from public;
