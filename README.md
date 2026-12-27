# Billio — Receipt & Dispatch App

Zero-VPS, $0-cost receipt and update distribution app for book distributors. Single React/TypeScript codebase deploying simultaneously as an **installable PWA (iOS/Web on Vercel)** and a **native Android APK (Capacitor 6, cloud-built via GitHub Actions)**.

- **AI/Developer Context:** See [AGENTS.md](AGENTS.md) for the compact single-source-of-truth architecture and resolved gotchas.
- **Live Web/PWA:** `https://billio-app.vercel.app` (interactive mock preview: `/preview`, smart install page: `/join`)
- **Figma Design System & Prototype:** [Billio — Design System & Screens](https://www.figma.com/design/UyO547Awxe40XohwoaPQlE)

## Stack
- **Frontend:** Vite + React 18 + TypeScript + Tailwind CSS + `vite-plugin-pwa`
- **Mobile:** Capacitor 6 (`com.billio.app`) + `@capgo/capacitor-social-login@6.0.1`
- **Backend:** Supabase (Auth, Postgres + RLS, Private Storage, Deno Edge Functions)
- **Push:** Firebase Spark (FCM HTTP v1 for Android) + Web Push VAPID (iOS PWA)
- **OCR:** Gemini Flash (`gemini-3.5-flash-lite`) via Admin-only Edge Function

## Local Development (`pnpm` only)
```powershell
pnpm install
cp .env.example .env.local   # fill VITE_* keys
pnpm run dev
pnpm run typecheck
pnpm run build
```

## Supabase Backend Setup
1. Run `supabase/migrations/0001_billio_schema.sql` in the SQL Editor (includes tables, enums, triggers, RLS, explicit `GRANT`s, and private `receipt-images` bucket).
2. Promote your Admin account after first sign-in:
   ```sql
   update public.profiles
   set role = 'admin', status = 'approved'
   where lower(email) = lower('YOUR_ADMIN_EMAIL@gmail.com')
   returning id, email, role, status;
   ```
3. Set Edge Function secrets (`FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `OCR_API_KEY`).
4. Deploy Edge Functions (with `--no-verify-jwt`; Admin JWT & role are enforced inside `supabase/functions/_shared/auth.ts`):
   ```powershell
   pnpm dlx supabase functions deploy ocr-extract --no-verify-jwt
   pnpm dlx supabase functions deploy dispatch-receipt --no-verify-jwt
   pnpm dlx supabase functions deploy notify-admin-signup --no-verify-jwt
   ```
5. Create a Database Webhook (`profiles` → `INSERT`) targeting `notify-admin-signup`.
6. Update `app_config.android_version.apk_url` once your release APK is hosted.

## Cloud Android APK Build (No Android Studio Needed)
Every push to `main` triggers `.github/workflows/android-apk.yml`, which builds `app-debug.apk` in the cloud, prints its exact signing SHA-1 in the log, and uploads **`billio-debug-apk`** as a downloadable Artifact under **Actions**.

Required GitHub Actions Secrets:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_VAPID_PUBLIC_KEY`
- `VITE_WHATSAPP_NUMBER`
- `VITE_GOOGLE_WEB_CLIENT_ID` *(Web application Client ID only — never the Client Secret)*
- `GOOGLE_SERVICES_JSON` *(optional if committed in private repo)*
- `ANDROID_DEBUG_KEYSTORE_B64` *(optional persistent keystore)*
