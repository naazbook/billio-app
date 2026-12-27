# Billio — Value Audit, Conflict Review & Upgrade Plan

> **Scope Rule:** Everything in this document stays strictly inside Billio's existing mission and architecture — a **zero-VPS, $0-cost receipt & dispatch distribution app** for book distributors and their bookstore buyers (`React 18 + Vite 6 + Tailwind 3 + Capacitor 6 + Supabase + FCM/VAPID + Gemini OCR`).
>
> **Status:** **Implemented & Deployed** (Phases 1–3, Security Batch A, Compliance/Accuracy Batch B, Compact `2×2`/`4×1` Widgets & Unseen Digest Batch C, Custom `_v2` Notification Tones, Admin-only Desktop Shell, Spring Motion & Live Browser Retest). Remaining optional items are listed at the bottom.

---

## 1. Core Value Thesis (Billio vs. WhatsApp)

Book distributors already send receipt photos on WhatsApp for free. Billio only wins if it reliably beats WhatsApp on **three jobs**:

1. **Zero-mess archive** — Receipts never get buried in chat threads, forwarded media, or lost when a phone changes.
2. **Proof of delivery & accountability** — The distributor knows *which specific shops* opened a dispatch (and can nudge the ones that haven't).
3. **Structured, searchable record** — Order `#`, amount, summary, date, and photo stay linked together for fast month-end reconciliation.

---

## 2. Why Someone Would NOT Use Billio Today (Friction Audit)

| Friction / Bug | Current Location | Impact |
| :--- | :--- | :--- |
| **Admin can't see *who* hasn't read a receipt** | `src/pages/AdminHomePage.tsx`, `src/pages/ReceiptFocusPage.tsx` | Dashboard shows `3/5 Seen` with no recipient breakdown or follow-up action. |
| **No search, date filter, or pagination for Admin** | `src/pages/AdminHomePage.tsx` (`limit(50)`) | After 50 dispatches, older receipts silently vanish from the feed. |
| **No edit, re-dispatch, or delete flow** | `src/pages/ReceiptFocusPage.tsx`, `src/pages/AdminScanPage.tsx` | One OCR typo, wrong buyer checkbox, or blurry photo is permanent. |
| **Hardcoded zones (`North/South/East/West/Central`)** | `src/types/billio.ts`, `src/pages/AdminBuyersPage.tsx` | Real distributors group by routes, markets, cities, or delivery days. |
| **Phone-only capture & awkward PC workflow** | `src/pages/AdminScanPage.tsx`, `src/hooks/useMedia.ts` | No drag-and-drop, clipboard paste (`Ctrl+V`), or phone→PC live scan relay. |
| **No offline reading for buyers** | `src/sw.ts`, `src/pages/BuyerHomePage.tsx` | Bookstores in basements/markets with weak signal can't open recent receipts. |
| **Buyers can't share a receipt out of the app** | `src/pages/ReceiptFocusPage.tsx` | Only "Download to Gallery" exists; buyers can't forward to an accountant/WhatsApp in 1 tap. |
| **Amount stored only as free-text string** | `supabase/migrations/0001_billio_schema.sql` | Cannot sum daily/monthly totals, sort by amount, or export clean CSV accounting sheets. |
| **Deep links lost on login** | `src/App.tsx` (`ProtectedRoute` → `<Navigate to="/" />`) | Opening `/receipt/:id` or `/scan-relay/:id` while signed out drops the destination after Google Sign-In. |
| **Single-tap zoom fights double-tap & pinch-zoom** | `src/pages/ReceiptFocusPage.tsx` (`onClick` + `onDoubleClick`) | Both handlers toggle zoom, causing accidental 175% jumps and cancelling double-taps. |
| **Slow signed-URL fan-out** | `src/pages/AdminHomePage.tsx`, `src/pages/BuyerHomePage.tsx` | Up to 50 individual `createSignedUrl()` calls on every pull-to-refresh instead of one batch request. |
| **No duplicate order `#` guard** | `src/pages/AdminScanPage.tsx` | Easy to double-dispatch the same invoice accidentally. |
| **Sideload APK friction on Android** | `src/pages/JoinPage.tsx` | "Install unknown apps" deters non-technical shopkeepers; web/PWA path should feel equally first-class. |
| **No quick-entry widget or icon unread badge** | `android/`, `vite.config.ts` | Users forget to check Billio between push notifications. |

---

## 3. Complete Feature, Upgrade & Fix Backlog

### A. Core Accountability & Speed (Beat WhatsApp)
1. **Batch signed URLs** — Replace per-row `createSignedUrl()` loops with one `createSignedUrls(paths, 1800)` call mapped by path.
2. **Recipient Read-Status panel on `ReceiptFocusPage` (Admin view)** — List every recipient with shop name, zone, `Seen <time>` / `Not seen`, plus a **1-tap WhatsApp nudge** (`https://wa.me/<phone>?text=...`) pre-filled with the order `#`.
3. **Admin search, zone/unseen filters & pagination** — Search order `#`, amount, summary, and shop name; filter `All / Unseen / Zone`; replace hardcoded `limit(50)` with incremental "Load more" (pages of 25).
4. **Edit, add/remove recipients & delete receipt (Admin)** — Fix OCR typos, adjust recipients on an existing dispatch, or delete a receipt (including its Storage object).
5. **Custom Zones (editable in `app_config`)** — Replace hardcoded `DEFAULT_ZONES` with admin-managed route/market names (e.g., *Monday Route*, *Daryaganj*).
6. **Duplicate `order_no` soft warning** — Warn before sending if the same `order_no` was dispatched in the last 30 days (non-blocking — user can confirm "Send anyway").
7. **"Scan Next" batch flow** — After dispatch, offer a 1-tap "Scan Next Receipt" button (optionally preserving selected buyers/zone).
8. **1-Tap Native/Web Share on `ReceiptFocusPage`** — Forward receipt image + Order `#`/amount caption directly via Android share sheet (`@capacitor/share`) or Web Share API (`navigator.share`).
9. **Fix zoom gesture conflict** — Remove `onClick` zoom toggle on `ReceiptFocusPage`; keep double-tap + header zoom button + native pinch-zoom.
10. **Preserve deep-link return URL across auth** — Remember the intended route (`/receipt/:id`, `/scan-relay/:id`) when redirecting through Google Sign-In.

### B. PC ↔ Phone Workflow
11. **Desktop drag-and-drop + clipboard paste (`Ctrl+V`)** on `AdminScanPage` — Paste screenshots from billing software or drop JPG/PNG files directly onto the scan card (0 new deps).
12. **Phone-to-PC "Live Scan" via QR + Supabase Realtime** — Desktop `/admin/scan` generates a short-lived QR code (`/scan-relay/:sessionId`). Scanning on the admin's phone uploads the compressed photo to Supabase Storage and broadcasts `{ image_path, preview_note }` straight into the PC screen, triggering OCR automatically.
13. **Web Share Target (PWA) & Android Share Intent** — Share an invoice photo from Gallery/WhatsApp directly into Billio Scan:
    - PWA: `share_target` in `vite.config.ts` + `POST /share-target` handler in `src/sw.ts`.
    - Android native: `ACTION_SEND` (`image/*`) intent-filter in `AndroidManifest.xml`.
14. **"Open on PC / Phone" quick QR** — Copyable deep-link for a receipt or `/join` install card.

### C. Widgets & Quick Entry
15. **PWA App Shortcuts + App Badging API** — Add `shortcuts` (*Scan Receipt*, *Pending Buyers*, *Unread Receipts*) in `vite.config.ts` and call `navigator.setAppBadge(unreadCount)` on supported iOS 16.4+ PWA / Android browsers.
16. **Android Home Screen Widgets (Capacitor 6 + Kotlin `AppWidgetProvider`)**:
    - **Admin widget (4×1 / 2×2):** Sent today count, pending buyer badge, 1-tap `Scan` deep-link.
    - **Buyer widget (4×2):** Latest 2 receipts (Order `#`, amount, unread dot) tapping straight into `/receipt/:id`.

### D. Offline Reliability & Light Accounting
17. **Offline receipt cache (metadata + images)** — Cache last 20 receipts in `localStorage`/IndexedDB and viewed receipt images keyed by `receipt.id` (ignoring expiring `?token=` query strings). **Wiped automatically on `signOut()`.**
18. **Structured numeric amount + receipt date + CSV export** — Add nullable `amount_numeric` (`numeric(12,2)`) and `receipt_date` (`date`) columns to `public.receipts`, show **Today / This Month total** in Admin KPIs, and add 1-tap CSV export for month-end books.
19. **Clearer `/join` Web/PWA vs. APK choice** — Keep APK CTA for Android push, while making "Continue / Install as Web App" clean and reassuring for buyers hesitant about sideloading.

---

## 4. Lightweight Dependencies & Plugins Strategy

Strictly pinned to **Capacitor 6** (matching `@capacitor/core: ^6.2.0` and `AGENTS.md`). Use `pnpm` only.

| Package | Purpose | Notes |
| :--- | :--- | :--- |
| `@capacitor/share@^6` | Native Android share sheet for forwarding receipt photo + caption | Falls back to `navigator.share` / download on web & iOS. |
| `@capacitor/preferences@^6` | Persist widget JSON snapshot in Android `SharedPreferences` | Readable directly by native Kotlin `AppWidgetProvider`. |
| *Zero-dep:* `createSignedUrls`, `navigator.setAppBadge`, `onPaste`/`onDrop`, `share_target`, `shortcuts`, Supabase Realtime, `Blob` CSV export | Performance, PC workflow, PWA shortcuts/badges, CSV | 0 KB added dependencies. |

**Explicitly skip:** Redux/Zustand, heavy PDF/chart libraries, Lenis or animation libraries, or Capacitor v7/v8/v9 packages.

---

## 5. Deep Backend & Frontend Conflict Audit

Revisiting the full list against the actual codebase revealed these real conflicts — each must be handled explicitly during implementation:

### Conflict 1 — `storage.objects` is NOT cleaned up on `receipts` deletion
- **Cause:** `0001_billio_schema.sql` cascades deletes from `receipts` → `receipt_recipients`, but Postgres does **not** remove files from the `receipt-images` Storage bucket.
- **Risk:** Orphaned images silently eat free-tier Storage quota.
- **Fix:** Delete flow must remove the DB row and call `supabase.storage.from('receipt-images').remove([image_path])` (ignore `not found` errors so partial failures stay recoverable).

### Conflict 2 — Private signed URLs break naive Service Worker caching
- **Cause:** `src/sw.ts` skips all cross-origin requests (`url.origin !== self.location.origin`), and Supabase signed URLs include an expiring `?token=...` query param that changes on every batch fetch.
- **Risk:** Naive URL-keyed caching misses every single time; stale signed URLs break offline image loading; **security leak** if cached receipts persist after `signOut()` on a shared shop phone.
- **Fix:** Store offline metadata (`image_path`, `order_no`, etc. — no expiring URLs) + image blobs in a dedicated Cache/IndexedDB bucket keyed by `receipt_id` (not the full signed URL), refresh signed URLs when online, and **purge the entire offline cache on `signOut()`**.

### Conflict 3 — PWA `share_target` with `files` sends `POST`, hitting Vercel 405
- **Cause:** `src/sw.ts` currently returns early for any non-GET request (`if (request.method !== 'GET') return;`). A Web Share Target sending an image file requires `method: "POST"`, `enctype: "multipart/form-data"`, which Vercel's static server rejects with `405 Method Not Allowed`.
- **Fix:** Add an explicit `fetch` handler in `src/sw.ts` for `request.method === 'POST' && url.pathname === '/share-target'`, read `formData.get('image')`, stash the blob in Cache API (`billio-share-tmp`), and respond with `Response.redirect('/admin/scan?shared=1', 303)`. Note: **PWA `share_target` does not work in iOS Safari PWA or inside Capacitor Android WebView** — Android APK needs a native `ACTION_SEND` intent-filter in `AndroidManifest.xml`.

### Conflict 4 — `RootGate` & `ProtectedRoute` wipe deep-link URLs after login
- **Cause:** `src/App.tsx` redirects unauthenticated requests to `<Navigate to="/" replace />`, discarding the original pathname/query (`/receipt/:id`, `/scan-relay/:id`, `/admin/scan`).
- **Risk:** Breaks Android widgets, notification deep-links, shared receipt links, and Phone-to-PC Live Scan when the session isn't already active.
- **Fix:** Save `window.location.pathname + window.location.search` into `sessionStorage.setItem('billio_post_auth_path', ...)` before redirecting to `/`, and navigate there once `AuthContext` resolves an approved profile (clear key immediately after use; restrict to same-origin relative paths starting with `/`).

### Conflict 5 — `AndroidManifest.xml` has NO `billio://` deep-link or `ACTION_SEND` intent-filter
- **Cause:** `android/app/src/main/AndroidManifest.xml` only registers `ACTION_MAIN` / `CATEGORY_LAUNCHER` on `MainActivity`.
- **Risk:** Android Home Screen Widget buttons (`billio://admin/scan`, `billio://receipt/<id>`) and sharing from WhatsApp/Gallery into the APK will do nothing without manifest + JS intent handling.
- **Fix:** Keep `launchMode="singleTask"`, add `intent-filter` entries for `billio://` scheme and `ACTION_SEND` (`image/*`), and handle incoming intents in `MainActivity` (bridge or `@capacitor/app` `appUrlOpen`). Also verify **all** changes build cleanly in `.github/workflows/android-apk.yml` (remember: no local Android Studio).

### Conflict 6 — Custom Zones & orphaned buyer `zone` values
- **Cause:** Replacing `DEFAULT_ZONES` with `app_config` (`key = 'zones'`) means admins can rename or delete a zone while existing buyers in `profiles.zone` still hold the old string.
- **Risk:** `<select value={buyer.zone}>` in `AdminBuyersPage.tsx` would visually appear wrong or silently fail to display the buyer's real zone.
- **Fix:** Keep `profiles.zone` as plain `text` (zero breaking schema change). When rendering a buyer's zone `<select>`, append their current `buyer.zone` as an option if it isn't in the active `zones` list, and clearly mark it `(archived)` until reassigned.

### Conflict 7 — Batch `createSignedUrls()` partial errors & index mismatch
- **Cause:** `createSignedUrls(paths, expiresIn)` returns per-item `{ path, signedUrl, error }` entries where individual rows can fail (missing/deleted file).
- **Risk:** Mapping by array index or assuming non-null crashes or binds the wrong receipt image to the wrong order!
- **Fix:** Deduplicate non-empty paths before calling, and build a `Map<string, string>` keyed by `item.path` (only when `!item.error && item.signedUrl`).

### Conflict 8 — `amount_numeric` parsing across locales (`₹`, `$`, commas, ranges)
- **Cause:** OCR currently returns free-text `amount` (e.g., `"₹1,250.50"`, `"$245.00"`, `"Rs. 3,400/-"` or `""`).
- **Risk:** Aggressive regex or `NOT NULL` constraint would either corrupt totals or fail valid dispatches.
- **Fix:** Keep `amount text` as the source-of-truth display value. Add `amount_numeric numeric(12,2)` and `receipt_date date` as **nullable** columns. Extract numeric cleanly (strip currency symbols, spaces, trailing `/-`, and commas), returning `null` if ambiguous. Always allow the admin to override `amount_numeric` / `receipt_date` in the scan/edit form.

### Conflict 9 — Phone-to-PC Live Scan requires authenticated Admin on phone
- **Cause:** `receipt-images` Storage RLS strictly enforces `public.is_admin()` on `INSERT`, and `ocr-extract` enforces `requireAdmin(req)` via Bearer JWT.
- **Risk:** If the admin scans the desktop QR code with a phone browser that isn't signed in to Billio as Admin, the upload fails with 403/401.
- **Fix:** That RLS boundary **must remain locked** (never weaken it). Combine with Conflict 4's `billio_post_auth_path` redirect so the phone smoothly signs in as Admin once, then lands right back on `/scan-relay/:sessionId` and uploads securely. Also set a short session TTL (e.g., 5 minutes) and use a random `crypto.randomUUID()` channel ID.

### Conflict 10 — Editing `receipt_recipients` & notification deduplication
- **Cause:** `receipt_recipients` has `unique (receipt_id, user_id)`. Adding a buyer who already exists causes a `23505` conflict, and removing a buyer who already read the receipt destroys their `read_at` audit trail.
- **Fix:** Diff existing vs. new recipient IDs: `upsert(..., { onConflict: 'receipt_id,user_id', ignoreDuplicates: true })` for additions (optionally triggering push *only* for newly added buyers), and only delete explicitly unchecked recipients with a confirmation prompt if they already have `read_at`.

### Conflict 11 — Capacitor 6 vs. latest npm versions
- **Cause:** Installing `@capacitor/share` or `@capacitor/preferences` without a major version pin pulls v7/v8, which fails Gradle compilation against `@capacitor/android@6.2.0`.
- **Fix:** Always pin explicitly: `pnpm add @capacitor/share@^6.0.0 @capacitor/preferences@^6.0.0` (and `@capacitor/app@^6.0.0` if needed for widget/intent URL handling).

### Conflict 12 — Edge Function CORS & `PATCH`/`DELETE` methods
- **Cause:** `supabase/functions/_shared/auth.ts` sets `'Access-Control-Allow-Methods': 'POST, OPTIONS'`.
- **Risk:** Any future Edge Function update using `PATCH`/`DELETE` would fail browser preflight CORS.
- **Fix:** Keep new mutations on `POST` (matching existing convention), or update `corsHeaders` when needed. Use direct RLS-protected Supabase client queries for simple Admin `receipts` edits/deletes where push isn't required.

### Conflict 13 — `ReceiptFocusPage` Admin vs. Buyer query scope
- **Cause:** `Buyer` RLS lets buyers read only their own `receipt_recipients` row; `Admin` RLS lets admin read all rows.
- **Risk:** Fetching recipient profiles on `ReceiptFocusPage` for buyers would leak nothing (blocked by RLS) or show an error banner if not gated by `profile?.role === 'admin'`.
- **Fix:** Only query all recipients + `profiles` (for shop name, zone, phone) when `profile?.role === 'admin'`.

### Conflict 14 — `android-apk.yml` secret & build-path constraints
- **Cause:** CI builds `assembleDebug` only when specific paths change and prints a warning if `ANDROID_DEBUG_KEYSTORE_B64` is empty (causing a random SHA-1 that breaks Google Sign-In).
- **Risk:** Adding native Kotlin widget files without a local Gradle check increases the chance of a CI syntax typo.
- **Fix:** Keep Kotlin widget code minimal and self-contained (zero extra Gradle dependencies), and verify every Java/Kotlin/XML file carefully before pushing. Remember that `pnpm exec cap sync android` runs inside CI.

### Conflict 15 — `VITE_APP_VERSION` & `app_config.android_version`
- **Cause:** `android-apk.yml` currently hardcodes `VITE_APP_VERSION: '1.0.0'`.
- **Fix:** When shipping the APK containing the new Capacitor 6 plugins & widget, bump `VITE_APP_VERSION` (or read from `package.json`) so `ApkUpdateBanner` prompts existing APK users properly.

---

## 6. Direct Codebase Implementation Plan

### Phase 1 — Quick Wins & Core Fixes (Low risk, zero native changes)
1. **Migration:** `supabase/migrations/0002_billio_upgrades.sql`
   - Add nullable `amount_numeric numeric(12,2)` and `receipt_date date` to `public.receipts`.
   - Seed `app_config` key `'zones'` with `["North", "South", "East", "West", "Central"]` (`on conflict do nothing`).
   - Add index `idx_receipts_order_no on public.receipts (lower(order_no))` for fast search & duplicate check.
2. **Types & Helpers:**
   - `src/types/billio.ts` — Add `amount_numeric`, `receipt_date`, `ReceiptRecipientDetail`, `DEFAULT_ZONES` fallback helper, `parseNumericAmount()`.
   - `src/lib/supabase.ts` — Add `createReceiptSignedUrls(paths, expiresIn)` batch helper returning `Map<string, string>`.
3. **Deep-link auth preservation:**
   - `src/App.tsx` — Save/restore `billio_post_auth_path` across Google Sign-In for `ProtectedRoute` and `RootGate`.
4. **Admin Feed & Receipt Management:**
   - `src/pages/AdminHomePage.tsx` — Batch signed URLs, search box (order `#`, amount, summary, shop name), `Unseen` + dynamic zone filters, pagination (`25` per page + Load more), KPI for **Today / Month total** (when `amount_numeric` present), 1-tap CSV export, `setAppBadge` clear for admin.
   - `src/pages/ReceiptFocusPage.tsx` — Remove accidental `onClick` zoom toggle; add Admin-only **Recipient Read-Status panel** (`Seen` / `Not seen` + **1-tap WhatsApp nudge**), **Edit** sheet (order `#`, amount, `amount_numeric`, `receipt_date`, summary, recipients diff), **Delete** receipt (DB + Storage cleanup), and **Share** button (Web Share fallback now; upgraded to `@capacitor/share` in Phase 3).
5. **Admin Scan Upgrade:**
   - `src/pages/AdminScanPage.tsx` — Desktop drag-and-drop & `Ctrl+V` clipboard paste, `amount_numeric` & `receipt_date` fields, duplicate `order_no` soft warning (last 30 days), dynamic zones from `app_config`, and **"Scan Next"** post-dispatch option (preserve recipients toggle).
   - `supabase/functions/dispatch-receipt/index.ts` — Accept optional `amount_numeric` & `receipt_date`.
   - `supabase/functions/ocr-extract/index.ts` — Optionally extract `receipt_date` (`YYYY-MM-DD`) and `amount_numeric`.
6. **Buyer Feed & Custom Zones:**
   - `src/pages/BuyerHomePage.tsx` — Batch signed URLs + `navigator.setAppBadge(unreadCount)` + offline metadata snapshot (cleared on `signOut()`).
   - `src/pages/AdminBuyersPage.tsx` — Load/manage editable `zones` (`app_config`) + gracefully display archived buyer zones.
   - `src/context/AuthContext.tsx` — Clear offline receipt cache/IndexedDB on `signOut()`.

### Phase 2 — PC ↔ Phone Workflow & PWA Offline
1. **PWA Manifest & Service Worker:**
   - `vite.config.ts` — Add `shortcuts` (*Scan Receipt*, *Pending Buyers*, *Unread Receipts*) and `share_target` (`/share-target`, POST multipart `image`).
   - `src/sw.ts` — Handle `POST /share-target` (stash image in `billio-share-tmp`, redirect `303` to `/admin/scan?shared=1`) + keyed receipt image offline cache (by `receipt_id`, cleared on sign-out).
   - `src/pages/AdminScanPage.tsx` — Detect `?shared=1`, pull image from `billio-share-tmp`, compress, upload, run OCR, and clear cache entry.
2. **Phone-to-PC "Live Scan" Relay:**
   - `src/pages/ScanRelayPage.tsx` (new route `/scan-relay/:sessionId`, Admin-protected) — Opens camera on phone, compresses, uploads to `receipt-images`, sends `{ image_path, order_id }` via Supabase Realtime `broadcast` channel `billio-relay-<sessionId>`.
   - `src/pages/AdminScanPage.tsx` — Desktop button *"Scan with Phone"* opens modal with QR code pointing to `/scan-relay/:sessionId` and listens on the Realtime channel; auto-populates preview & triggers OCR upon receipt.

### Phase 3 — Native Android Plugins, Share Intent & Home Screen Widgets
1. **Install Capacitor 6 plugins (`pnpm` only):**
   - `pnpm add @capacitor/share@^6.0.0 @capacitor/preferences@^6.0.0 @capacitor/app@^6.0.0`
2. **Wire native Share & Widget snapshot writer:**
   - `src/hooks/useMedia.ts` — Upgrade `shareReceiptImage()` to use `@capacitor/share` on Android (saving temp file to `Directory.Cache` and passing URI).
   - `src/lib/widgetBridge.ts` — Write compact JSON snapshot (`role`, `unread_count`, `sent_today`, `pending_buyers`, `latest_receipts[]`) to `@capacitor/preferences` under key `billio_widget_state` whenever Admin/Buyer feeds load or clear on `signOut()`.
3. **Android Native (`android/app/src/main/`):**
   - `AndroidManifest.xml` — Add `billio://` deep-link intent-filter, `ACTION_SEND` (`image/*`) share intent-filter, and `<receiver>` declarations for Admin & Buyer widgets.
   - `res/layout/widget_admin.xml`, `res/layout/widget_buyer.xml`, `res/xml/widget_admin_info.xml`, `res/xml/widget_buyer_info.xml` — Minimal Obsidian-themed widget layouts.
   - `BillioAdminWidget.kt` / `BillioBuyerWidget.kt` — Read `CapacitorStorage` `SharedPreferences` JSON key `billio_widget_state` and render `PendingIntent` deep links (`billio://admin/scan`, `billio://receipt/<id>`).
   - `MainActivity.java` — Handle `billio://` and `ACTION_SEND` image intents cleanly (with `appUrlOpen` in `App.tsx`).
   - Bump `VITE_APP_VERSION` in `.github/workflows/android-apk.yml` so existing APKs see the update banner.

---

## 7. Verification Checklist (Per Phase)

- `pnpm run typecheck` and `pnpm run build` pass with zero errors.
- Manual smoke checks on:
  - Batch signed URLs with a missing/deleted Storage object (no crash, fallback icon shown).
  - Admin read-status panel + WhatsApp nudge link formatting (with/without country code).
  - `AdminScanPage` desktop `Ctrl+V` paste, drag-drop, duplicate `order_no` warning, and "Scan Next".
  - `signOut()` wipes offline receipt cache and widget snapshot.
  - Deep-link redirect: open `/receipt/<id>` signed out → Google Sign-In → lands back on `/receipt/<id>`.
  - Edge Functions (`ocr-extract`, `dispatch-receipt`) redeployed with `--no-verify-jwt` only when explicitly approved.
  - GitHub Actions `android-apk.yml` green build for Phase 3 native changes.

---

## 8. Confirmed Decisions (Ready After Figma Design)

1. **Execution timing:** Deferred until the new upgrade UIs & animations are designed in Figma (`UyO547Awxe40XohwoaPQlE`).
2. **Currency default for CSV / totals:** **`INR / ₹`**.
3. **WhatsApp nudge country code:** **`+91` (India)** default prefix for 10-digit numbers without a country code.
4. **Supabase migration & Edge Functions:** Approved — write + run `0002_billio_upgrades.sql` and redeploy Edge Functions with `--no-verify-jwt` when execution begins.
5. **Workspace root:** Confirmed — `C:\Users\USER\.gemini\antigravity\scratch\billio`.


---

## 9. v1.2 Strategy — Sound, Personalization, Gestures & UI Craft Polish

> **Note on Uploaded Tunes:** In this turn no new audio files were attached beyond the two clips uploaded in the previous turn (`billio_receipt.wav` — crisp shimmering chime, `billio_admin.mp3` — soft warm two-note ping). Those two are currently mapped as:
> - **Receipt Dispatches / Buyer Approvals / Success confirmation:** `billio_receipt.wav` (bright, cuts through noisy bookstore counters)
> - **Admin Buyer Requests / Soft UI notifications:** `billio_admin.mp3` (calmer two-note ping)
> - When additional clips are uploaded, they can be auditioned and mapped into `public/sounds/` and `android/app/src/main/res/raw/` in minutes.

### A. Personalized Notification Experience
| Feature | Strategy | Cost / Dependency |
| :--- | :--- | :--- |
| **In-app Sound Preview & Tone Picker (`ProfilePage`)** | Copy both tones to `public/sounds/` so users can tap **Preview** and pick `Chime`, `Soft Ping`, or `Vibrate only` + toggle UI micro-feedback (`haptics` / `sound`). | 0 KB deps (`HTMLAudioElement` + `localStorage`) |
| **Quiet Hours (`10 PM – 8 AM IST`)** | Respectful default window for non-urgent alerts (`billio_admin_v2` / digests) so shopkeepers never mute Billio at the OS level. | Zero-cost preference flag (future Edge Function read) |
| **Shop-Name & Route Copy** | Lead buyer alerts with `{shop_name}` / `#order_no` and exact `₹` total so one glance on the lock screen gives full context. | Implemented in `dispatch-receipt` / `notify-buyer-approved` |
| **End-of-Day Unseen Digest (6 PM IST)** | Single daily summary via Supabase `pg_cron` → Edge Function listing *only* shops that haven't opened today's receipts (skipped if `0` unseen). | $0 free tier (`pg_cron` + `pg_net`) |
| **Branded Lock-Screen Polish** | Monochrome `@drawable/ic_stat_billio` + emerald `#22C55E` tint + `tag` deduplication + distinct `_v2` channel tones. | Already wired |

### B. Fluid Interactivity & Gesture System (GPU-only, 0 heavy libs)
- **Horizontal Swipe Navigation (`useSwipeTabs`)**: Left/right drag across top-level tabs (`Feed ↔ Buyers ↔ Me` for Admin; `Feed ↔ Me` for Buyer) with damped live `translate3d` offset, subtle opacity preview, and haptic snap at threshold (`68px` or fast flick). Properly ignores vertical scrolls, inputs, `<select>`, and horizontally scrollable chip rows.
- **Universal Pull-to-Refresh**: Already active on `AdminHomePage` & `BuyerHomePage`; extend subtle top-drag refresh feel to `ReceiptFocusPage` (refreshes read-status & signed URLs).
- **Synced Haptics + Micro-Audio (`src/lib/feedback.ts`)**:
  - Light tick (`8ms`) on tab switches / chip taps
  - Crisp pop (`12ms`) + subtle warm tone on Receipt Scan / Send success / Approval
  - Double-tap buzz (`[10, 40, 14]`) on Delete / Duplicate Warning
  - Always respects `prefers-reduced-motion` and user sound/haptic toggles.

### C. Faster Transitions & Asymmetric UI Craft Polish
- **Faster Snappy Timing:** Tighten page transitions from `320–340ms` down to **`190–240ms`** using `cubic-bezier(0.22, 1, 0.36, 1)` (feels instant on mid-range Android phones).
- **Asymmetric Hierarchy:** Featured dark receipt row contrasts against light `#F4F4F5` rows; tabular `JetBrains Mono` strictly for IDs/dates/`₹` amounts/counts; `Inter` strictly for UI labels, shop names, and body copy.
- **Strict Token Harmony:** Standardize Emerald-Obsidian (`#09090B`, `#141417`, `#1C2F27`, `#22C55E`, `#4ADE80`, `#D1FADF`) + Sheet (`#FFFFFF`, `#F4F4F5`, `#111111`) across every screen, modal, and dock — zero stray blues/grays.
- **Staggered Feed Entrance:** Subtle GPU-only `.transition-row-in` stagger on receipt rows (`30ms` step, capped at first 6 rows so long feeds never feel slow).
- **More Transition Screens / Micro-Moments:**
  - Crisp `SplashScreen` (already using `billio-splash-2732.png` + `billio-splash-transition.mp4`)
  - Dedicated **Dispatch Success Pulse** micro-state inside `AdminScanPage` (`Send & Scan Next`) synced with the crisp receipt chime + haptic buzz.

### D. Additional High-Value Suggestions (Backlog)
1. **Live Unread Indicator Dot on `FloatingDock`** (subtle amber badge on `Buyers` when pending requests > 0).
2. **Long-Press Quick Actions on Receipt Row** (preview `WhatsApp Nudge` / `Share` / `Copy #Order` without opening Focus View).
3. **Weekly Distributor Pulse Card** (compact 1-line trend on `AdminHomePage`: e.g., `↑ 14% vs last week · 92% opened within 4h`).
4. **Notification Shade Actions (Native Android)** — *"Mark Seen"* / *"Open WhatsApp"* buttons directly inside the notification tray.
