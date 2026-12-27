import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ObsidianArcs } from '@/components/ObsidianArcs';

export function PrivacyPolicyPage() {
  const navigate = useNavigate();

  return (
    <div className="transition-dissolve min-h-screen bg-white text-[#111111]">
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[36px] px-6 pb-7 pt-5 text-white shadow-[0_20px_50px_rgba(0,0,0,0.2)]">
          <ObsidianArcs />
          <div className="relative z-10 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="frosted-btn flex h-10 w-10 items-center justify-center rounded-full"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <span className="tabular-mono text-[10px] uppercase tracking-[0.14em] text-[#4ADE80]">
              DPDP Act 2023
            </span>
          </div>
          <div className="relative z-10 mt-5 flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 text-[#D1FADF]" strokeWidth={1.6} />
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">Privacy Policy</h1>
              <p className="text-xs text-zinc-400">Effective December 27, 2026</p>
            </div>
          </div>
        </header>
      </div>

      <main className="mx-auto max-w-2xl space-y-6 px-6 pb-16 pt-8 text-sm leading-relaxed text-zinc-700 safe-bottom">
        <section>
          <h2 className="text-base font-semibold text-[#111111]">1. What We Collect</h2>
          <p className="mt-2">
            Billio collects only the minimum details needed to deliver book dispatch receipts: your name, email address (via Google Sign-In or email auth), optional phone number, bookstore/shop name, delivery zone, device push token (FCM/VAPID), and receipt photos uploaded by the distributor.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">2. How Data Is Used</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>To verify bookstore accounts and route receipts only to assigned recipients.</li>
            <li>To send instant receipt dispatch, buyer request, and approval push notifications.</li>
            <li>
              To extract order number, INR amount, date, and item summary from distributor-uploaded receipt images via <strong>Google Gemini Flash OCR</strong> (admin-only, never used for advertising).
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">3. Storage &amp; Security</h2>
          <p className="mt-2">
            Receipt images are stored in a <strong>private Supabase Storage bucket</strong> protected by Row Level Security and served only via short-lived signed URLs. Offline receipt copies stored on your device are wiped automatically when you sign out. We never sell or rent your data.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">4. Your Rights &amp; Account Deletion</h2>
          <p className="mt-2">
            Under India&rsquo;s Digital Personal Data Protection Act (DPDP Act, 2023), you may access, correct, or erase your account at any time. You can permanently delete your account inside the app under <strong>Profile → Delete Account</strong>, which removes your profile, push tokens, and recipient links.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">5. Contact</h2>
          <p className="mt-2">
            For data or privacy requests, contact your distributor administrator directly or email <span className="tabular-mono font-medium text-[#111111]">nbddigi@gmail.com</span>.
          </p>
        </section>
      </main>
    </div>
  );
}
