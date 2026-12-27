<div align="center">
  <img src="public/billio-icon-1024.png" alt="Billio Logo" width="88" height="88" />
  <h1>Billio — Receipt &amp; Dispatch</h1>
  <p><strong>Zero-VPS, $0-cost receipt &amp; dispatch distribution platform for Indian book distributors (<code>INR / ₹</code>, <code>+91</code>).</strong></p>

  <p>
    <a href="https://github.com/naazbook/billio-app/releases/latest/download/billio-latest.apk"><strong>⬇ Download Latest Android APK (v1.1.0)</strong></a>
    &nbsp;·&nbsp;
    <a href="https://billio-app.vercel.app"><strong>🌐 Open Web / PWA</strong></a>
    &nbsp;·&nbsp;
    <a href="https://billio-app.vercel.app/join"><strong>📲 Smart Install (/join)</strong></a>
    &nbsp;·&nbsp;
    <a href="https://www.figma.com/design/UyO547Awxe40XohwoaPQlE"><strong>🎨 Figma Design System</strong></a>
  </p>

  <br />
  <img src="public/billio-og.png" alt="Billio App Preview" width="760" />
</div>

---

## Why Billio?

Book distributors already send invoice photos over WhatsApp — where receipts get buried in chats, lost on phone switches, and offer no proof that a bookstore actually opened them. **Billio** replaces that chaos with a single React/TypeScript codebase running as both a **Vercel PWA (iOS/Web)** and a **self-updating Capacitor 6 Android APK**.

- **Zero-mess archive:** Structured Order `#`, `₹` amount, date, summary, and photo linked forever in private storage.
- **Proof of delivery:** Real-time `Seen` ratios with **1-tap `+91` WhatsApp nudges** for unread shops.
- **Build once, update over the air:** Install `billio-latest.apk` once — future UI and feature updates pull automatically with rollback safety.

---

## Feature Showcase

### Admin Desk (Mobile + Dedicated Desktop Shell)
- **Desktop Layout (`lg:`+):** Persistent `248px` Emerald-Obsidian sidebar, Master-Detail dispatch feed with inline **Receipt Inspector**, two-column **Buyers & Zones** manager, side-by-side Receipt Focus, and centered **Edit** modal — while leaving mobile `100%` native-feeling.
- **Accurate KPIs & Weekly Pulse:** Live Postgres RPC totals (`Dispatched Today ₹`, `This Month ₹`, `Total Sent`, `Active Buyers`, 7-day trend & open rate).
- **Search, Filter & Export:** Search order `#`, `₹` amount, summary, or shop; filter `Unseen` or dynamic routes; paginate beyond 50; export formula-safe **UTF-8 CSV** (Excel `₹` compatible).
- **Scan, OCR & PC ↔ Phone Relay:** Camera capture (`1200px` JPEG), desktop drag-and-drop & **`Ctrl+V` paste**, **QR Live Scan Relay** (Supabase Realtime), Gemini Flash OCR with animated laser scanner loop, 30-day duplicate `order_no` warning, and **Send & Scan Next**.
- **Native Share-In:** Share invoice photos straight from WhatsApp or Gallery into Billio Scan (`ACTION_SEND` on Android APK with EXIF rotation + PWA `share_target`).

### Bookstore Buyer Experience
- **Instant Push Alerts:** Custom `_v2` Android tones (`billio_receipt.wav` chime for receipts, `billio_admin.mp3` soft ping for buyer requests), emerald `#22C55E` lock-screen accent, and cold-start deep linking.
- **Offline Reading:** Last 20 receipt metadata rows + viewed receipt images cached locally (wiped automatically on sign-out).
- **Share & Zoom:** Pinch / double-tap zoom, native Share Sheet (`@capacitor/share`), and unread app icon badge.
- **Compact Android Home Screen Widgets:** Resizable **`Billio Compact (2×2)`** (half-width × ~1/3 screen) and **`Billio Strip (4×1)`** widgets with 1-tap `+ Scan` / `Open` deep links.

### Security & Compliance
- Hardened Supabase RLS (`protect_receipt_recipient_keys()` IDOR lock, `is_admin()` checks `status = 'approved'`, zone lock post-onboarding, 5 MB image-only bucket).
- Vercel security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`).
- Android `allowBackup="false"`, `minSdkVersion 23`, `targetSdkVersion 35`, locked persistent keystore SHA-1.
- DPDP Act 2023 ready **`/privacy`**, **`/terms`**, **Forgot Password**, and in-app **Delete Account**.

---

## Architecture & Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Vite 6, React 18, TypeScript, Tailwind CSS 3, `Inter` typography (tabular numerals) |
| **Mobile** | Capacitor 6 (`com.billio.app`), `@capgo/capacitor-updater@6`, `@capgo/capacitor-social-login@6.0.1`, `@capacitor/app`, `@capacitor/share`, `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/push-notifications` |
| **Backend** | Supabase (`qzmlstmkwdciiootaljq`): Auth, Postgres + RLS, Private Storage, 6 Deno Edge Functions |
| **Push & OCR** | Firebase Spark (FCM HTTP v1) + Web Push VAPID · Gemini Flash (`gemini-3.5-flash-lite`) |
| **Hosting & CI** | Vercel (PWA + security headers) · GitHub Actions (manual APK build + automatic OTA web bundle) |

---

## Future Updates Guide (Zero APK Rebuild Needed!)

`android-apk.yml` is locked to **manual-only (`workflow_dispatch`)**, so normal pushes to `main` are fast and never rebuild the APK.

### How to Push a Web / UI / Feature Update (100% Zero-Touch OTA)
1. **Just push your changes to `main`** (`git push origin main`).
2. Vercel updates the Web/iOS PWA instantly in ~30s.
3. GitHub Actions (`Build & Publish OTA Web Bundle`) automatically:
   - Builds `billio-web-bundle.zip` tagged with `1.1.<run_number>`.
   - Overwrites the permanent Release asset: `https://github.com/naazbook/billio-app/releases/download/ota-latest/billio-web-bundle.zip`.
   - `PATCH`es `public.app_config` (`key = 'web_bundle'`) in Supabase automatically via `SUPABASE_SERVICE_ROLE_KEY`.
4. Every installed Android APK automatically shows **`Pulling Billio v1.1.<n>...`**, downloads once, restarts cleanly, and rolls back automatically if a bundle ever fails to boot.

> **One-time setup:** Add **`SUPABASE_SERVICE_ROLE_KEY`** to **GitHub → Repo → Settings → Secrets and variables → Actions** so the workflow can auto-bump `app_config.web_bundle`. No manual zip uploads or SQL ever needed again.

### When DO You Need to Rebuild the APK?
Only when modifying native Android code (`android/**`), permissions, widgets, or adding a Capacitor plugin:
- Go to **GitHub → Actions → Build Android APK → Run workflow**.
- It builds with your locked persistent SHA-1 and overwrites **`billio-latest.apk`** at the permanent Release URL automatically.

---

## Mandatory Production Settings Checklist

- **Supabase Migrations (in order):** `0001_billio_schema.sql` → `0002_billio_upgrades.sql` → `0003_security_hardening.sql` → `0004_kpi_rpc.sql` → `0005_web_bundle_config.sql`.
- **Supabase Edge Function Secrets:** `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `OCR_API_KEY`, `WEBHOOK_SECRET`.
- **Edge Functions (deploy with `--no-verify-jwt`):** `ocr-extract`, `dispatch-receipt`, `notify-admin-signup`, `notify-buyer-approved`, `delete-account`, `unseen-digest`.
- **DB Trigger & Digest:** `trg_notify_admin_signup` (`pg_net` + `x-webhook-secret`) and optional `pg_cron` job `billio-unseen-digest-6pm-ist` (`30 12 * * *` UTC).
- **Google Cloud Console:** Android OAuth client (`com.billio.app`) locked to your persistent SHA-1 (`24:D6:12:2A:73:F4:8F:86:BA:DB:5C:CF:EE:DF:D5:2B:AB:12:F7:51`) and Firebase API key restricted to the same package + SHA-1.
- **GitHub Actions Secrets:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VITE_WHATSAPP_NUMBER`, `VITE_GOOGLE_WEB_CLIENT_ID`, `SUPABASE_SERVICE_ROLE_KEY` (for zero-touch OTA auto-bump), `ANDROID_DEBUG_KEYSTORE_B64`, and optional `GOOGLE_SERVICES_JSON`.

---

## Local Development (`pnpm` only)

```powershell
pnpm install
cp .env.example .env.local
pnpm run dev
pnpm run typecheck
pnpm run build
```

---

## Tribute & Credits

Built with care for **Naaz Book Store** — bringing calm, speed, and accountability to everyday book distribution.

<p>
  <strong>Designed &amp; Engineered by Arif</strong><br />
  Independent Full-Stack &amp; Mobile Product Developer<br />
  <a href="https://arif-dev.prsnlos.workers.dev/">🌐 Portfolio Website</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/lucifer-kj">💻 GitHub (@lucifer-kj)</a>
</p>

<sub>More architecture &amp; handoff notes live in <a href="AGENTS.md">AGENTS.md</a> and <a href="UPGRADE_PLAN.md">UPGRADE_PLAN.md</a>.</sub>
