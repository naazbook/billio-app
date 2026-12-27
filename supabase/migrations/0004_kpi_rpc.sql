-- ============================================================================
-- Billio — Batch B Accurate Admin KPI Aggregate RPC & Weekly Pulse
-- Fixes silent PAGE_SIZE = 25 undercounting on AdminHomePage.
-- ============================================================================

create or replace function public.get_admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_month_start date := date_trunc('month', v_today)::date;
  v_week_start date := (v_today - interval '6 days')::date;
  v_prev_week_start date := (v_today - interval '13 days')::date;
  v_prev_week_end date := (v_today - interval '7 days')::date;
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Approved admin privileges required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_sent', coalesce((select count(*) from public.receipts), 0),
    'today_total', coalesce((
      select sum(coalesce(amount_numeric, 0))
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date) = v_today
    ), 0),
    'month_total', coalesce((
      select sum(coalesce(amount_numeric, 0))
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date) >= v_month_start
    ), 0),
    'week_count', coalesce((
      select count(*)
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date) >= v_week_start
    ), 0),
    'prev_week_count', coalesce((
      select count(*)
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date)
        between v_prev_week_start and v_prev_week_end
    ), 0),
    'week_total_recipients', coalesce((
      select count(*)
      from public.receipt_recipients rr
      join public.receipts r on r.id = rr.receipt_id
      where coalesce(r.receipt_date, (r.created_at at time zone 'Asia/Kolkata')::date) >= v_week_start
    ), 0),
    'week_seen_recipients', coalesce((
      select count(*)
      from public.receipt_recipients rr
      join public.receipts r on r.id = rr.receipt_id
      where coalesce(r.receipt_date, (r.created_at at time zone 'Asia/Kolkata')::date) >= v_week_start
        and rr.read_at is not null
    ), 0),
    'active_buyers', coalesce((
      select count(*) from public.profiles where role = 'buyer' and status = 'approved'
    ), 0),
    'pending_count', coalesce((
      select count(*) from public.profiles where role = 'buyer' and status = 'pending'
    ), 0)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_admin_dashboard_stats() to authenticated;
