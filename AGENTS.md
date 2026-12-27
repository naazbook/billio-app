# Billio — Project Context (Compact Handoff)

Zero-VPS receipt & dispatch app for a book distributor. Single React/TS codebase deploying as **Vercel PWA (iOS/Web)** and **Capacitor 6 Android APK**.

## Strict Rules
- Package manager: **`pnpm` only** (never `npm`/`yarn`/`bun`).
- Never commit `.env.local` or secrets (`FIREBASE_SERVICE_ACCOUNT`, `VAPID_PRIVATE_KEY`, `OCR_API_KEY`).
- No Android Studio/Gradle locally — APKs build in the cloud via `.github/workflows/android-apk.yml`.
- Do not add Lenis or heavy scroll/animation libs; use GPU `transform`/`opacity` + native hooks in `src/hooks/useGestures.ts`.

## Key Stack & Config
- **Frontend:** Vite 6, React 18, TypeScript, Tailwind CSS 3, `vite-plugin-pwa` (`injectManifest`, `src/sw.ts`).
- **Native:** Capacitor 6 (`com.billio.app`), `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/push-notifications`, `@capgo/capacitor-social-login@6.0.1` (**stay on v6**, not v9).
- **Backend:** Supabase project ref `qzmlstmkwdciiootaljq` (`https://billio-app.vercel.app`).
- **Repo:** `https://github.com/naazbook/billio-app.git` (`main`).
- **Figma:** `https://www.figma.com/design/UyO547Awxe40XohwoaPQlE` (22 tokens, 9 screens, `cubic-bezier(0.22, 1, 0.36, 1)`).
- **Theme:** Emerald-Obsidian & Sheet (`.obsidian-emerald-card`, `ObsidianArcs`, `#09090B` / `#141417` / `#FFFFFF` / `#F4F4F5`, mint `#D1FADF` Scan CTA, `Inter` + `JetBrains Mono`).

## Structure Map
- `src/context/AuthContext.tsx` — Native Android Google Sign-In (`SocialLogin.login({ provider: 'google', options: { style: 'standard' } })` → `signInWithIdToken`) + Web OAuth fallback.
- `src/hooks/useGestures.ts` — `usePullToRefresh`, `useSwipeDownDismiss`.
- `src/hooks/useMedia.ts` — Capacitor Camera (`1200px` JPEG compression) + Filesystem save + web fallbacks.
- `src/hooks/usePushNotifications.ts` — Android FCM (`billio_receipts` channel) + iOS PWA VAPID Web Push.
- `src/components/` — `BillioLogo`, `ObsidianArcs`, `FloatingDock` (`Feed | Buyers | Me`), `SplashScreen` (`/billio-splash-transition.mp4`), `ApkUpdateBanner`.
- `src/pages/` — `JoinPage`, `AuthPage`, `OnboardingPage`, `WaitingRoomPage`, `AdminHomePage`, `AdminScanPage`, `AdminBuyersPage`, `BuyerHomePage`, `ReceiptFocusPage`, `ProfilePage`, `PrototypePreviewPage` (`/preview`).
- `supabase/migrations/0001_billio_schema.sql` — Tables, enums, triggers, RLS, explicit `GRANT`s, private `receipt-images` bucket.
- `supabase/functions/` — `_shared/auth.ts`, `_shared/push.ts`, `ocr-extract`, `dispatch-receipt`, `notify-admin-signup`.
- `.github/workflows/android-apk.yml` — Cloud APK build + base64 keystore restore + SHA-1 print verification.

## Resolved Gotchas (Do Not Reintroduce)
1. **Supabase `GRANT`s:** Explicit `GRANT` statements are required for `anon`, `authenticated`, and `service_role` (otherwise `42501 permission denied`).
2. **`protect_profile_privileges()` trigger:** Must check `if auth.uid() is not null and not public.is_admin()` so SQL Editor / `service_role` (`auth.uid() is null`) can promote Admin.
3. **Edge Function JWT gateway:** Deploy all 3 functions with **`--no-verify-jwt`**; `_shared/auth.ts` verifies the Bearer token via `adminClient.auth.getUser(token)` (works with `sb_publishable_...` / ES256) and checks `profiles.role === 'admin'`.
4. **Gemini OCR model:** Updated to **`gemini-3.5-flash-lite`** (`gemini-2.0-flash` and `gemini-2.5-flash` returned 404 for new keys).
5. **Native Google Sign-In (`@capgo/capacitor-social-login@6.0.1`):**
   - Do **not** pass `scopes` (requires `MainActivity` modification).
   - Use **`style: 'standard'`** (`GetSignInWithGoogleOption`), not `'bottom'` (triggers `[16] Account reauth failed` via `setFilterByAuthorizedAccounts(true)`).
   - Android OAuth client (`Naaz Book Store` project `795790621022`) must match the **installed APK's actual SHA-1** printed by CI (`DB:EC:06:01:6C:C9:4C:D2:AA:63:47:F1:25:24:E9:24:25:78:D2:FB` on latest build; local debug keystore is `24:D6:...F7:51`).
   - Firebase `google-services.json` (`billio-51292` / `603308375079`) is used for FCM push only.
6. **Native `/join` hiding:** Guarded with `!isNativePlatform()` in `AuthPage` and `JoinPage`.

## Commands
```powershell
pnpm run typecheck
pnpm run build
pnpm dlx supabase functions deploy ocr-extract --no-verify-jwt
pnpm dlx supabase functions deploy dispatch-receipt --no-verify-jwt
pnpm dlx supabase functions deploy notify-admin-signup --no-verify-jwt
```

## Remaining / Optional
- Redeploy `ocr-extract` with `gemini-3.5-flash-lite` and verify OCR + full dispatch → buyer notification flow.
- Confirm Web Push (iOS Home Screen PWA) and Android FCM receipt notification end-to-end.
- Upload release APK to GitHub Releases or Cloudflare R2 and update `app_config.android_version.apk_url`.
- Align `ANDROID_DEBUG_KEYSTORE_B64` secret scope if consistent `24:D6:...F7:51` signing is desired on future CI builds.
