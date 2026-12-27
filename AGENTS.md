# Billio — Project Context (Compact Handoff)

Zero-VPS, $0-cost receipt & dispatch app for Indian book distributors (`INR / ₹`, `+91`). Single React/TS codebase deploying as **Vercel PWA (iOS/Web)** and **Capacitor 6 Android APK (`v1.1.0`, `versionCode 2`)**.

## Strict Rules
- Package manager: **`pnpm` only** (never `npm`/`yarn`/`bun`).
- Never commit `.env.local`, `*.keystore`, `*.jks`, `tsconfig.tsbuildinfo`, or secrets (`FIREBASE_SERVICE_ACCOUNT`, `VAPID_PRIVATE_KEY`, `OCR_API_KEY`, `WEBHOOK_SECRET`).
- Stay on **Capacitor 6** (`@capacitor/core@^6.2.0`, `@capgo/capacitor-social-login@6.0.1`, `@capacitor/app@^6.0.0`, `@capacitor/share@^6.0.0`) — do not upgrade to v7/v8/v9.
- No Android Studio/Gradle locally — APKs build in the cloud via `.github/workflows/android-apk.yml`.
- No Lenis or heavy animation/state libs; use GPU-only `transform`/`opacity` CSS springs (`--ease-spring: cubic-bezier(0.34, 1.4, 0.5, 1)`) + `src/hooks/useGestures.ts`.

## Key Stack & Config
- **Frontend:** Vite 6, React 18, TypeScript, Tailwind CSS 3, `vite-plugin-pwa` (`injectManifest`, `src/sw.ts` with `POST /share-target` + `shortcuts`).
- **Mobile:** Capacitor 6 (`com.billio.app`), `android:allowBackup="false"`, `billio://` deep links, `ACTION_SEND` (`image/*`) share-in (`MainActivity.java` with background `ExecutorService`, `inSampleSize`, EXIF rotation), compact widgets (`BillioCompactWidget` `2×2`, `BillioStripWidget` `4×1`, `BillioWidgetPlugin.java`), custom tones (`res/raw/billio_receipt.wav`, `res/raw/billio_admin.mp3` on `_v2` channels).
- **Backend:** Supabase project ref `qzmlstmkwdciiootaljq` (`https://billio-app.vercel.app`).
- **Repo:** `https://github.com/naazbook/billio-app.git` (`main`).
- **Figma:** `https://www.figma.com/design/UyO547Awxe40XohwoaPQlE` (Pages 1–2 original + Page 3 `03 — Upgrade Flows, Widgets & Motion`).
- **Security Headers:** Configured in `vercel.json` (CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`).

## Structure Map
- `src/context/AuthContext.tsx` — Native Android Google Sign-In (`style: 'standard'`), cleans `user_devices` token + offline cache + widget snapshot + app badge before `signOut({ scope: 'local' })`.
- `src/hooks/useGestures.ts` — `usePullToRefresh`, `useSwipeDownDismiss`, `useSwipeTabs` (horizontal left/right tab drag).
- `src/hooks/useMedia.ts` — Capacitor Camera (`1200px` JPEG), Filesystem save, and `shareReceiptImage()` (`@capacitor/share` + Web Share fallback).
- `src/hooks/usePushNotifications.ts` — Restores `'enabled'` state on mount, creates `billio_receipts_v2` (`billio_receipt`) and `billio_admin_v2` (`billio_admin`), removes only registration handles (preserves global tap listener in `App.tsx`).
- `src/lib/` — `supabase.ts` (batch `createReceiptSignedUrls`, `fetchZonesConfig`, `saveZonesConfig`), `offlineCache.ts` (last 20 metadata + keyed image cache + share pickup), `feedback.ts` (synced haptics + audio preview/prefs), `widgetBridge.ts`, `platform.ts`.
- `src/components/` — `AdminDesktopShell` (Admin-only `248px` `lg:` sidebar; mobile untouched), `FloatingDock` (with live amber pending dot), `ErrorBoundary`, `SplashScreen`, `BillioLogo`, `ObsidianArcs`, `ApkUpdateBanner`.
- `src/pages/` — `JoinPage`, `AuthPage` (Forgot password + Privacy/Terms), `OnboardingPage`, `WaitingRoomPage` (rotating tips), `AdminHomePage` (Master-Detail desktop + accurate KPI RPC + Weekly Pulse + search/filters/pagination/CSV), `AdminScanPage` (drag/drop, `Ctrl+V`, OCR laser loop, QR Relay radar, duplicate guard, Scan Next), `ScanRelayPage`, `AdminBuyersPage` (2-col desktop + editable Zones manager + archived preservation), `BuyerHomePage` (offline badge + `max-w-lg` desktop framing), `ReceiptFocusPage` (side-by-side desktop + centered Edit modal + `+91` WhatsApp nudge + Share + Delete), `ProfilePage` (Alert Tone preview/prefs + Delete Account), `PrivacyPolicyPage` (`/privacy`), `TermsPage` (`/terms`), `PrototypePreviewPage` (`/preview`, lazy-loaded & gated to DEV/Admin).

## Supabase Migrations (All Applied Live)
1. `0001_billio_schema.sql` — Tables, enums, triggers, RLS, explicit `GRANT`s, private `receipt-images` bucket.
2. `0002_billio_upgrades.sql` — Nullable `amount_numeric`, `receipt_date` (backfilled), `order_no`/`receipt_date` indexes, `app_config` `'zones'` seed.
3. `0003_security_hardening.sql` — `protect_receipt_recipient_keys()` (fixes IDOR), `is_approved_buyer()` on recipient `SELECT`, `is_admin()` checks `status = 'approved'`, locks `zone` after onboarding, blocks `blocked` profile edits, 5 MB + image MIME limits on `receipt-images`.
4. `0004_kpi_rpc.sql` — Admin-only `get_admin_dashboard_stats()` RPC (accurate DB-wide totals + Weekly Pulse open rate).

## Edge Functions (All 6 Deployed with `--no-verify-jwt`)
- `_shared/auth.ts` — Origin-allowlist CORS, `requireAdmin()` (`status === 'approved'`), `isValidReceiptPath()`, `timingSafeEqualStr()`.
- `_shared/push.ts` — FCM HTTP v1 (`_v2` channels, custom sounds, `#22C55E` color, `deep_link`) + Web Push VAPID + diagnostic `errors[]` + stale token pruning (`UNREGISTERED` / `SENDER_ID_MISMATCH` / `404` / `410`).
- `ocr-extract` — Gemini Flash (`gemini-3.5-flash-lite`), extracts `order_no`, `amount`, `amount_numeric`, `receipt_date`, `summary_text`.
- `dispatch-receipt` — Validates path & recipient cap (200), rolls back on recipient insert failure, sends `billio_receipts_v2`.
- `notify-admin-signup` — Constant-time `x-webhook-secret` (paired with live `trg_notify_admin_signup` trigger + `WEBHOOK_SECRET`), sends `billio_admin_v2`.
- `notify-buyer-approved` — Verifies `buyer.status === 'approved'`, sends `billio_receipts_v2`.
- `delete-account` — Authenticated self-deletion (blocks deleting last approved Admin).
- `unseen-digest` — Fail-closed `WEBHOOK_SECRET`, 6 PM IST daily summary via `pg_cron` (`30 12 * * *` UTC).

## Resolved Gotchas (Do Not Reintroduce)
1. **Gradle debug signing:** `android/app/build.gradle` explicitly points `signingConfigs.debug` at `android/app/persistent-debug.keystore` (copied from `ANDROID_DEBUG_KEYSTORE_B64` in CI) so SHA-1 stays locked to `24:D6:12:2A:73:F4:8F:86:BA:DB:5C:CF:EE:DF:D5:2B:AB:12:F7:51`.
2. **Android notification channels are immutable:** Bump channel ID (`_v2`) whenever changing a notification sound.
3. **Never call `PushNotifications.removeAllListeners()`** inside `usePushNotifications.ts` — it wipes `App.tsx`'s global cold-start tap listener.
4. **Native Google Sign-In (`@capgo/capacitor-social-login@6.0.1`):** Do not pass `scopes`; keep `style: 'standard'`.
5. **Private signed URLs vs. offline cache:** Key offline image cache by `receipt_id` (not expiring `?token=` URLs) and wipe on `signOut()`.
6. **PWA `share_target`:** `src/sw.ts` must intercept `POST /share-target` and redirect `303` to `/admin/scan?shared=1` (avoids Vercel 405).

## Commands
```powershell
pnpm run typecheck
pnpm run build
pnpm dlx supabase functions deploy <name> --no-verify-jwt --yes
```

## Remaining Optional / Manual Follow-Ups
- Push latest commits to `main` to trigger Vercel + `v1.1.0` cloud APK build (includes compact `2×2`/`4×1` widgets & Admin desktop shell).
- Delete temporary QA accounts when done testing: `delete from auth.users where email in ('qa-admin@billio.test', 'qa-buyer@billio.test');`.
- Optional: Schedule `pg_cron` `30 12 * * *` for `unseen-digest` using the existing `WEBHOOK_SECRET`.
- Optional: When Figma MCP Starter rate limit resets, run the nested auto-layout `fills = []` cleanup pass on Page 3 (`03 — Upgrade Flows, Widgets & Motion`).
