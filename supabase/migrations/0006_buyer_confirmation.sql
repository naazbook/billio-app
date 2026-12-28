-- ============================================================================
-- Billio — Buyer Receipt Confirmation & Accurate Monthly Spend KPI Fix
-- 1. Adds buyer_status ('sent' | 'confirmed' | 'issue'), confirmed_at, buyer_note
--    to public.receipt_recipients.
-- 2. Keeps receipt_id / user_id locked for non-admins and sanitizes buyer_note.
-- 3. Upgrades get_admin_dashboard_stats() so today_total / month_total parse
--    legacy text amounts when amount_numeric is NULL, and returns confirm/issue counts.
-- ============================================================================

alter table public.receipt_recipients
  add column if not exists buyer_status text not null default 'sent'
    check (buyer_status in ('sent', 'confirmed', 'issue')),
  add column if not exists confirmed_at timestamptz,
  add column if not exists buyer_note text;

-- Ensure buyers can only update their own receipt feedback fields safely
create or replace function public.protect_receipt_recipient_keys()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.receipt_id := old.receipt_id;
    new.user_id := old.user_id;
    -- Preserve initial read_at once set
    if old.read_at is not null and new.read_at is null then
      new.read_at := old.read_at;
    end if;
    -- Normalize buyer_note length
    if new.buyer_note is not null then
      new.buyer_note := left(btrim(new.buyer_note), 240);
      if new.buyer_note = '' then
        new.buyer_note := null;
      end if;
    end if;
    -- Auto-stamp confirmed_at when marking confirmed
    if new.buyer_status = 'confirmed' and new.confirmed_at is null then
      new.confirmed_at := now();
    end if;
    if new.buyer_status = 'sent' then
      new.confirmed_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_receipt_recipient_keys on public.receipt_recipients;
create trigger trg_protect_receipt_recipient_keys
  before update on public.receipt_recipients
  for each row
  execute function public.protect_receipt_recipient_keys();

-- Backfill safe helper to parse numeric amount from display string if needed
create or replace function public.safe_parse_amount(p_amount text)
returns numeric
language plpgsql
immutable
as $$
declare
  v_clean text;
begin
  if p_amount is null or btrim(p_amount) = '' then
    return 0;
  end if;
  v_clean := regexp_replace(p_amount, '/-+$', '');
  v_clean := regexp_replace(v_clean, '[^0-9.]', '', 'g');
  -- Keep only first decimal point if malformed
  if v_clean = '' or v_clean = '.' or v_clean ~ '\..*\.' then
    return 0;
  end if;
  return greatest(0, round(v_clean::numeric, 2));
exception when others then
  return 0;
end;
$$;

-- Upgrade admin KPI RPC to never miss legacy rows without amount_numeric
-- and include confirmation/issue health metrics.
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
      select sum(coalesce(amount_numeric, public.safe_parse_amount(amount)))
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date) = v_today
    ), 0),
    'today_count', coalesce((
      select count(*)
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date) = v_today
    ), 0),
    'month_total', coalesce((
      select sum(coalesce(amount_numeric, public.safe_parse_amount(amount)))
      from public.receipts
      where coalesce(receipt_date, (created_at at time zone 'Asia/Kolkata')::date) >= v_month_start
    ), 0),
    'month_count', coalesce((
      select count(*)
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
    'confirmed_recipients', coalesce((
      select count(*) from public.receipt_recipients where buyer_status = 'confirmed'
    ), 0),
    'issue_recipients', coalesce((
      select count(*) from public.receipt_recipients where buyer_status = 'issue'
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
