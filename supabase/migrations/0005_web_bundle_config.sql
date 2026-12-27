-- ============================================================================
-- Billio — Self-Hosted OTA Web Bundle Config
-- Allows the installed Android APK to pull web UI/logic updates automatically
-- without rebuilding the APK. Admin-write-only via existing app_config RLS.
-- ============================================================================

insert into public.app_config (key, value)
values (
  'web_bundle',
  jsonb_build_object(
    'version', '1.1.0',
    'url', ''
  )
)
on conflict (key) do nothing;
