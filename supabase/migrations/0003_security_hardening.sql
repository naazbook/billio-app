-- ============================================================================
-- Billio — Batch A Security & Data Integrity Hardening Migration
-- Addresses C1 (IDOR on receipt_recipients), M1 (is_admin status check),
-- M9 (storage bucket limits), and L1 (zone lock & blocked profile updates).
-- ============================================================================

-- 1. C1: Prevent non-admin users from swapping receipt_id or user_id on receipt_recipients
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
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_receipt_recipient_keys on public.receipt_recipients;
create trigger trg_protect_receipt_recipient_keys
  before update on public.receipt_recipients
  for each row
  execute function public.protect_receipt_recipient_keys();

-- 2. C1: Ensure blocked buyers cannot SELECT their receipt_recipients metadata
drop policy if exists "receipt_recipients_buyer_select_own" on public.receipt_recipients;
create policy "receipt_recipients_buyer_select_own"
  on public.receipt_recipients for select
  to authenticated
  using (user_id = auth.uid() and public.is_approved_buyer());

-- 3. M1: Require approved status for admin helper
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and status = 'approved'
  );
$$;

-- 4. L1: Prevent buyers from changing their assigned zone after initial onboarding
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.status := old.status;
    new.email := old.email;
    if old.zone is not null and old.zone <> '' then
      new.zone := old.zone;
    end if;
  end if;
  return new;
end;
$$;

-- 5. L1: Prevent blocked users from modifying their own profile
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() and status <> 'blocked')
  with check (id = auth.uid() and status <> 'blocked');

-- 6. M9: Constrain receipt-images bucket to 5 MB and image MIME types only
update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'receipt-images';
