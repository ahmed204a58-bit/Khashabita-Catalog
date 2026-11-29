-- Khashabita: daily site visits for the admin analytics chart.
-- Run this script once in the Supabase SQL Editor.
-- Dates are grouped using Cairo local time. IP addresses and personal data are not stored.

create table if not exists public.khashabita_daily_visits (
  visit_date date primary key,
  visits bigint not null default 0 check (visits >= 0),
  updated_at timestamptz not null default now()
);

alter table public.khashabita_daily_visits enable row level security;
revoke all on table public.khashabita_daily_visits from anon, authenticated;

create or replace function public.increment_daily_site_visit()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit_date date := (now() at time zone 'Africa/Cairo')::date;
  v_visits bigint;
begin
  insert into public.khashabita_daily_visits (visit_date, visits, updated_at)
  values (v_visit_date, 1, now())
  on conflict (visit_date) do update
    set visits = public.khashabita_daily_visits.visits + 1,
        updated_at = now()
  returning visits into v_visits;

  return v_visits;
end;
$$;

create or replace function public.get_daily_site_visits(p_days integer default 7)
returns table (
  visit_date date,
  visits bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select
      (now() at time zone 'Africa/Cairo')::date as today,
      case when p_days = 30 then 30 else 7 end as day_count
  ),
  calendar as (
    select generate_series(
      bounds.today - (bounds.day_count - 1),
      bounds.today,
      interval '1 day'
    )::date as visit_date
    from bounds
  )
  select
    calendar.visit_date,
    coalesce(daily.visits, 0)::bigint as visits
  from calendar
  left join public.khashabita_daily_visits as daily
    on daily.visit_date = calendar.visit_date
  order by calendar.visit_date;
$$;

revoke all on function public.increment_daily_site_visit() from public;
revoke all on function public.increment_daily_site_visit() from anon, authenticated;
grant execute on function public.increment_daily_site_visit() to anon, authenticated;

revoke all on function public.get_daily_site_visits(integer) from public;
revoke all on function public.get_daily_site_visits(integer) from anon, authenticated;
grant execute on function public.get_daily_site_visits(integer) to anon, authenticated;

notify pgrst, 'reload schema';
