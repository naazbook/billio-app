-- ============================================================================
-- Billio — Zero-VPS Receipt & Dispatch App
-- Supabase PostgreSQL Migration: Schema, Enums, Triggers, Storage & RLS
-- ============================================================================

-- 1. Enums
do $$ begin
  create type public.user_status as enum ('pending', 'approved', 'blocked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.user_role as enum ('admin', 'buyer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.device_platform as enum ('android', 'ios_pwa');
exception when duplicate_object then null; end $$;

-- 2. Tables
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  shop_name text,
  phone text,
  zone text,
  status public.user_status not null default 'pending',
  role public.user_role not null default 'buyer',
  created_at timestamptz not null default now()
);

create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform public.device_platform not null,
  push_token jsonb not null,
  updated_at timestamptz not null default now(),
  unique (user_id, platform)
);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete restrict,
  order_no text not null default '',
  amount text not null default '',
  summary_text text not null default '',
  image_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.receipt_recipients (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz,
  unique (receipt_id, user_id)
);

create table if not exists public.app_config (
  key text primary key,
  value jsonb not null default '{}'::jsonb
);

-- Seed default Android APK version configuration
insert into public.app_config (key, value)
values (
  'android_version',
  jsonb_build_object(
    'min_version', '1.0.0',
    'apk_url', 'https://example.com/billio-latest.apk'
  )
)
on conflict (key) do nothing;

-- Useful indexes
create index if not exists idx_profiles_status_zone on public.profiles (status, zone);
create index if not exists idx_receipts_created_at on public.receipts (created_at desc);
create index if not exists idx_receipt_recipients_user_id on public.receipt_recipients (user_id);
create index if not exists idx_receipt_recipients_receipt_id on public.receipt_recipients (receipt_id);
create index if not exists idx_user_devices_user_id on public.user_devices (user_id);

-- 3. Helper functions (security definer to avoid RLS recursion)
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
  );
$$;

create or replace function public.is_approved_buyer()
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
      and status = 'approved'
  );
$$;

-- Prevent non-admin authenticated users from escalating role or status on profile update.
-- Allows Supabase SQL Editor / service_role (where auth.uid() is null) to manage roles.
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
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row
  execute function public.protect_profile_privileges();

-- 4. Auto-create profile on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url, status, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'avatar_url',
    'pending',
    'buyer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 5. Grants & Row Level Security
grant usage on schema public to anon, authenticated;
grant select on public.app_config to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.user_devices, public.receipts, public.receipt_recipients to authenticated;
grant insert, update, delete on public.app_config to authenticated;

alter table public.profiles enable row level security;
alter table public.user_devices enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_recipients enable row level security;
alter table public.app_config enable row level security;

-- PROFILES policies
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- USER_DEVICES policies
drop policy if exists "user_devices_own_all" on public.user_devices;
create policy "user_devices_own_all"
  on public.user_devices for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- RECEIPTS policies
drop policy if exists "receipts_admin_all" on public.receipts;
create policy "receipts_admin_all"
  on public.receipts for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "receipts_buyer_select_assigned" on public.receipts;
create policy "receipts_buyer_select_assigned"
  on public.receipts for select
  to authenticated
  using (
    public.is_approved_buyer()
    and exists (
      select 1
      from public.receipt_recipients rr
      where rr.receipt_id = receipts.id
        and rr.user_id = auth.uid()
    )
  );

-- RECEIPT_RECIPIENTS policies
drop policy if exists "receipt_recipients_admin_all" on public.receipt_recipients;
create policy "receipt_recipients_admin_all"
  on public.receipt_recipients for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "receipt_recipients_buyer_select_own" on public.receipt_recipients;
create policy "receipt_recipients_buyer_select_own"
  on public.receipt_recipients for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "receipt_recipients_buyer_update_read_at" on public.receipt_recipients;
create policy "receipt_recipients_buyer_update_read_at"
  on public.receipt_recipients for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- APP_CONFIG policies (public read for /join APK link & version check; admin write)
drop policy if exists "app_config_public_read" on public.app_config;
create policy "app_config_public_read"
  on public.app_config for select
  to anon, authenticated
  using (true);

drop policy if exists "app_config_admin_write" on public.app_config;
create policy "app_config_admin_write"
  on public.app_config for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Storage Bucket: receipt-images (private)
insert into storage.buckets (id, name, public)
values ('receipt-images', 'receipt-images', false)
on conflict (id) do update set public = false;

drop policy if exists "receipt_images_admin_upload" on storage.objects;
create policy "receipt_images_admin_upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'receipt-images' and public.is_admin());

drop policy if exists "receipt_images_admin_update_delete" on storage.objects;
create policy "receipt_images_admin_update_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'receipt-images' and public.is_admin());

drop policy if exists "receipt_images_read_admin_or_assigned" on storage.objects;
create policy "receipt_images_read_admin_or_assigned"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipt-images'
    and (
      public.is_admin()
      or (
        public.is_approved_buyer()
        and exists (
          select 1
          from public.receipts r
          join public.receipt_recipients rr on rr.receipt_id = r.id
          where r.image_path = storage.objects.name
            and rr.user_id = auth.uid()
        )
      )
    )
  );

-- Optional: Make the first account admin manually after first Google login:
-- update public.profiles set role = 'admin', status = 'approved' where email = 'you@example.com';
