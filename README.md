# Billio — Receipt & Dispatch App

Zero-VPS, $0-cost receipt and dispatch distribution app for Indian book distributors (`INR / ₹`, `+91`). Single React/TypeScript codebase deploying simultaneously as an **installable PWA (iOS/Web on Vercel)** and a **native Android APK (Capacitor 6, `v1.1.0`, cloud-built via GitHub Actions)**.

- **AI/Developer Context:** See [AGENTS.md](AGENTS.md) for architecture, migrations, Edge Functions, and resolved gotchas.
- **Upgrade History & Plan:** See [UPGRADE_PLAN.md](UPGRADE_PLAN.md) for completed batches and strategy.
- **Download Latest Android APK:** [billio-latest.apk](https://github.com/naazbook/billio-app/releases/latest/download/billio-latest.apk) *(permanent release link — auto-updates over the air after install)*
- **Live Web/PWA:** `https://billio-app.vercel.app` (install page: `/join`, about & updates: `/about`, legal: `/privacy` & `/terms`, DEV/Admin preview: `/preview`)
- **Figma Design System:** [Billio — Design System & Screens](https://www.figma.com/design/UyO547Awxe40XohwoaPQlE)

## Key Features
- **Admin Desk (Mobile + Dedicated Desktop Shell):** Persistent `lg:` sidebar, Master-Detail dispatch table + inline Receipt Inspector, DB-accurate `Today ₹` / `Month ₹` KPIs + Weekly Pulse, search/filter/pagination, formula-safe CSV export, edit/delete receipts, `+91` WhatsApp nudges, and editable Delivery Zones.
- **Scan & PC ↔ Phone Relay:** Camera capture (`1200px` JPEG), desktop drag-and-drop & `Ctrl+V` paste, QR Live Scan Relay (Supabase Realtime), Gemini Flash OCR with rotating laser scan loop, 30-day duplicate `order_no` guard, and `Send & Scan Next`.
- **Buyer App & Offline Support:** Instant push alerts, offline feed metadata & keyed image cache (wiped on sign-out), double-tap/pinch zoom, native Share Sheet (`@capacitor/share`), and unread app badge.
- **Custom Tones, Gestures & Compact Widgets:** `billio_receipt.wav` (`billio_receipts_v2`) & `billio_admin.mp3` (`billio_admin_v2`), in-app tone preview & prefs, horizontal swipe tab navigation, `ACTION_SEND` native share-in, and compact **`2×2`** & **`4×1`** Android Home Screen widgets.
- **Security & Compliance:** Hardened RLS (IDOR protection, approved-admin checks, zone lock, 5 MB image bucket limit), Vercel CSP/HSTS headers, `allowBackup="false"`, DPDP-ready `/privacy` & `/terms`, Forgot Password, and in-app **Delete Account**.

## Stack
- **Frontend:** Vite 6 + React 18 + TypeScript + Tailwind CSS 3 + `vite-plugin-pwa`
- **Mobile:** Capacitor 6 (`com.billio.app`, `@capacitor/app`, `@capacitor/share`, `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/push-notifications`, `@capgo/capacitor-social-login@6.0.1`)
- **Backend:** Supabase (Auth, Postgres + RLS, Private Storage, Deno Edge Functions)
- **Push:** Firebase Spark (FCM HTTP v1) + Web Push VAPID
- **OCR:** Gemini Flash (`gemini-3.5-flash-lite`)

## Local Development (`pnpm` only)
```powershell
pnpm install
cp .env.example .env.local   # fill VITE_* keys
pnpm run dev
pnpm run typecheck
pnpm run build
```

## Supabase Backend
1. Migrations applied in order under `supabase/migrations/`:
   - `0001_billio_schema.sql`
   - `0002_billio_upgrades.sql`
   - `0003_security_hardening.sql`
   - `0004_kpi_rpc.sql`
2. Edge Function secrets: `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `OCR_API_KEY`, `WEBHOOK_SECRET`.
3. Deploy Edge Functions (`--no-verify-jwt`; Admin JWT & role/status enforced inside `_shared/auth.ts`):
   ```powershell
   pnpm dlx supabase functions deploy ocr-extract --no-verify-jwt --yes
   pnpm dlx supabase functions deploy dispatch-receipt --no-verify-jwt --yes
   pnpm dlx supabase functions deploy notify-admin-signup --no-verify-jwt --yes
   pnpm dlx supabase functions deploy notify-buyer-approved --no-verify-jwt --yes
   pnpm dlx supabase functions deploy delete-account --no-verify-jwt --yes
   pnpm dlx supabase functions deploy unseen-digest --no-verify-jwt --yes
   ```
4. Sign-up notifications fire via the `trg_notify_admin_signup` DB trigger (`pg_net` + `x-webhook-secret`). Optional 6 PM IST digest runs via `pg_cron` (`30 12 * * *` UTC) targeting `unseen-digest`.

## Cloud Android APK Build (No Android Studio Needed)
Every push to `main` touching `src/**`, `public/**`, `index.html`, `capacitor.config.ts`, `android/**`, or `.github/workflows/android-apk.yml` builds **`billio-debug-apk`** (`v1.1.0`) using the persistent keystore from `ANDROID_DEBUG_KEYSTORE_B64` (wired via `signingConfigs.debug` in `android/app/build.gradle`).

Required GitHub Actions Secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VITE_WHATSAPP_NUMBER`, `VITE_GOOGLE_WEB_CLIENT_ID`, `ANDROID_DEBUG_KEYSTORE_B64`, and optional `GOOGLE_SERVICES_JSON`.
