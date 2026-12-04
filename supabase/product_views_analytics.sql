-- Khashabita: product view counts for admin analytics.
-- Run this script once in the Supabase SQL Editor.
-- Only aggregate product IDs and view counts are stored; no visitor data.

create table if not exists public.khashabita_product_views (
  product_id text primary key,
  views bigint not null default 0 check (views >= 0),
  updated_at timestamptz not null default now()
);

alter table public.khashabita_product_views enable row level security;
revoke all on table public.khashabita_product_views from anon, authenticated;

create or replace function public.track_product_view(p_product_id text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_views bigint;
begin
  if p_product_id is null or length(trim(p_product_id)) = 0 then
    raise exception 'Product ID is required';
  end if;

  insert into public.khashabita_product_views (product_id, views, updated_at)
  values (trim(p_product_id), 1, now())
  on conflict (product_id) do update
    set views = public.khashabita_product_views.views + 1,
        updated_at = now()
  returning views into v_views;

  return v_views;
end;
$$;

create or replace function public.get_product_view_stats()
returns table (
  product_id text,
  count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select product_views.product_id, product_views.views as count
  from public.khashabita_product_views as product_views
  where product_views.views > 0
  order by product_views.views desc;
$$;

revoke all on function public.track_product_view(text) from public;
revoke all on function public.track_product_view(text) from anon, authenticated;
grant execute on function public.track_product_view(text) to anon, authenticated;

revoke all on function public.get_product_view_stats() from public;
revoke all on function public.get_product_view_stats() from anon, authenticated;
grant execute on function public.get_product_view_stats() to anon, authenticated;

notify pgrst, 'reload schema';
