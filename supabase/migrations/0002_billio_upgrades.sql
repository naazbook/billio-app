-- ============================================================================
-- Billio — Phase 1 & 2 Upgrades Migration
-- Non-breaking additions: nullable numeric amount, receipt date, zones config,
-- and order_no search/duplicate-check index.
-- ============================================================================

-- 1. Structured nullable columns on receipts (100% backward compatible)
alter table public.receipts
  add column if not exists amount_numeric numeric(12, 2),
  add column if not exists receipt_date date;

-- 2. Backfill receipt_date from created_at for existing rows
update public.receipts
set receipt_date = (created_at at time zone 'Asia/Kolkata')::date
where receipt_date is null;

-- 3. Case-insensitive index for fast order_no search & 30-day duplicate guard
create index if not exists idx_receipts_order_no_lower
  on public.receipts (lower(order_no));

create index if not exists idx_receipts_receipt_date
  on public.receipts (receipt_date desc);

-- 4. Seed editable zones list in app_config (replaces hardcoded DEFAULT_ZONES)
insert into public.app_config (key, value)
values (
  'zones',
  '["North", "South", "East", "West", "Central"]'::jsonb
)
on conflict (key) do nothing;
