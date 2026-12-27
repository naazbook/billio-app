import { ArrowLeft, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ObsidianArcs } from '@/components/ObsidianArcs';

export function TermsPage() {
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
              Billio Terms
            </span>
          </div>
          <div className="relative z-10 mt-5 flex items-center gap-3">
            <FileText className="h-7 w-7 text-[#D1FADF]" strokeWidth={1.6} />
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">Terms of Service</h1>
              <p className="text-xs text-zinc-400">Effective December 27, 2026</p>
            </div>
          </div>
        </header>
      </div>

      <main className="mx-auto max-w-2xl space-y-6 px-6 pb-16 pt-8 text-sm leading-relaxed text-zinc-700 safe-bottom">
        <section>
          <h2 className="text-base font-semibold text-[#111111]">1. Purpose</h2>
          <p className="mt-2">
            Billio is a private receipt and dispatch sharing tool operated for authorized book distributors and their approved bookstore buyers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">2. Accounts &amp; Approval</h2>
          <p className="mt-2">
            New buyer accounts remain in a pending state until approved by the distributor administrator. The administrator may revoke or block access at any time if an account is no longer affiliated.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">3. Receipt Accuracy</h2>
          <p className="mt-2">
            OCR-extracted order numbers, dates, and INR totals are assistive conveniences. Always verify amounts against the original attached invoice photo before finalizing financial settlements.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">4. Acceptable Use</h2>
          <p className="mt-2">
            Do not upload unlawful content, attempt to access another bookstore&rsquo;s receipts, or abuse webhook/API endpoints. Violations may result in immediate account suspension.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#111111]">5. Availability &amp; Changes</h2>
          <p className="mt-2">
            Billio is provided on an as-is basis for day-to-day dispatch convenience. We may update these terms as features evolve; continued use after updates indicates acceptance.
          </p>
        </section>
      </main>
    </div>
  );
}
