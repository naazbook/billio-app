# Billio — Zero-VPS Receipt & Dispatch App

Lightweight, $0-cost receipt and update distribution app for book distributors. Single React/TypeScript codebase deploying simultaneously as an installable iOS PWA and a native Android APK.

## Quick Setup

### 1. Frontend Environment
```bash
pnpm install
cp .env.example .env.local
```
Fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`, and `VITE_WHATSAPP_NUMBER`.

### 2. Supabase Backend
1. Run `supabase/migrations/0001_billio_schema.sql` in the Supabase SQL Editor.
2. Promote your first account to Admin after signing in with Google:
   ```sql
   update public.profiles set role = 'admin', status = 'approved' where email = 'you@example.com';
   ```
3. Set Edge Function secrets:
   ```bash
   supabase secrets set FIREBASE_SERVICE_ACCOUNT='...'
   supabase secrets set VAPID_PUBLIC_KEY='...'
   supabase secrets set VAPID_PRIVATE_KEY='...'
   supabase secrets set VAPID_SUBJECT='mailto:admin@billio.app'
   supabase secrets set OCR_API_KEY='...'
   ```
4. Deploy Edge Functions:
   ```bash
   supabase functions deploy ocr-extract
   supabase functions deploy dispatch-receipt
   supabase functions deploy notify-admin-signup --no-verify-jwt
   ```
5. Create a Database Webhook in Supabase (`profiles` -> `INSERT`) pointing to `notify-admin-signup`.

### 3. Build Web / iOS PWA
```bash
pnpm run typecheck
pnpm run build
```
Deploy `dist/` to Cloudflare Pages or Vercel. Share `https://your-domain.com/join`.

### 4. Build Android APK (Capacitor)
```bash
pnpm run build
pnpm exec cap add android
pnpm exec cap sync android
pnpm exec cap open android
```
Place `google-services.json` from Firebase Spark into `android/app/` before building the signed APK in Android Studio. Update `app_config.android_version` in Supabase whenever you release a new APK.
