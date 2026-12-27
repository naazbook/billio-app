import { ArrowLeft, Globe, Github, RefreshCw, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BillioLogo } from '@/components/BillioLogo';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useOtaUpdate } from '@/hooks/useOtaUpdate';
import { triggerFeedback } from '@/lib/feedback';
import { APP_VERSION } from '@/types/billio';

const STACK_ITEMS = ['React 18', 'TypeScript', 'Capacitor 6', 'Supabase', 'Edge Functions', 'PWA'];

export function AboutPage() {
  const navigate = useNavigate();
  const { status, message, checkForUpdate } = useOtaUpdate(false);

  return (
    <div className="transition-dissolve min-h-screen bg-white text-[#111111] lg:bg-[#F4F4F5]">
      <div className="mx-auto max-w-xl px-3 pt-3 safe-top lg:px-6 lg:pt-8">
        {/* Top App Card */}
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[36px] px-7 pb-9 pt-6 text-white shadow-[0_20px_50px_rgba(0,0,0,0.2)]">
          <ObsidianArcs />
          <div className="relative z-10 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                navigate(-1);
              }}
              aria-label="Go back"
              className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <span className="rounded-full bg-[#22C55E]/15 px-3 py-1 text-[11px] font-medium text-[#D1FADF] ring-1 ring-[#22C55E]/25">
              v{APP_VERSION}
            </span>
          </div>

          <div className="relative z-10 mt-8 flex flex-col items-center text-center">
            <BillioLogo size={68} className="mb-4 shadow-[0_18px_40px_rgba(0,0,0,0.5)]" />
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">Billio</h1>
            <p className="mt-1.5 max-w-xs text-sm text-zinc-300">
              Fast, zero-bloat receipt &amp; dispatch updates for book distributors and bookstores.
            </p>
          </div>
        </header>
      </div>

      {/* Generous White-Space Body */}
      <main className="mx-auto max-w-xl space-y-5 px-5 pb-16 pt-7 safe-bottom lg:px-6">
        {/* Live Update Status Card */}
        <section className="rounded-3xl bg-[#F4F4F5] p-6 lg:bg-white lg:ring-1 lg:ring-zinc-200">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-zinc-500">
                App Updates
              </p>
              <p className="mt-1.5 text-base font-semibold text-[#111111]">
                {status === 'checking'
                  ? 'Checking for updates...'
                  : status === 'downloading'
                    ? 'Downloading update...'
                    : status === 'applying'
                      ? 'Update ready'
                      : `Billio v${APP_VERSION}`}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                {message ||
                  'Updates install automatically over the air — no manual APK reinstalls required.'}
              </p>
            </div>
            {status === 'up_to_date' && (
              <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-[#22C55E]" strokeWidth={1.75} />
            )}
            {status === 'applying' && (
              <Sparkles className="mt-1 h-5 w-5 shrink-0 text-[#22C55E]" strokeWidth={1.75} />
            )}
          </div>

          <button
            type="button"
            disabled={status === 'checking' || status === 'downloading'}
            onClick={() => {
              triggerFeedback('tap');
              void checkForUpdate(true);
            }}
            className="press-tactile mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-5 text-sm font-semibold text-[#D1FADF] disabled:opacity-60"
          >
            {status === 'checking' || status === 'downloading' ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
            )}
            Check for Updates
          </button>
        </section>

        {/* Developer Credit Card — Arif */}
        <section className="rounded-3xl bg-[#F4F4F5] p-6 lg:bg-white lg:ring-1 lg:ring-zinc-200">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-zinc-500">
            Designed &amp; Built By
          </p>

          <div className="mt-3 flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#09090B] text-xl font-semibold text-[#D1FADF]">
              A
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#111111]">Arif</h2>
              <p className="text-xs text-zinc-600">Full-Stack &amp; Mobile Product Developer</p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-zinc-700">
            Independent developer crafting fast, reliable, zero-bloat web and mobile tools for real-world businesses — focused on clean architecture, sharp interfaces, and effortless daily use.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href="https://arif-dev.prsnlos.workers.dev/"
              target="_blank"
              rel="noopener noreferrer"
              className="press-tactile flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-4 text-sm font-semibold text-white"
            >
              <Globe className="h-4 w-4 text-[#4ADE80]" strokeWidth={1.75} />
              Website
            </a>
            <a
              href="https://github.com/lucifer-kj"
              target="_blank"
              rel="noopener noreferrer"
              className="press-tactile flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-semibold text-[#111111] ring-1 ring-zinc-300 hover:bg-zinc-50"
            >
              <Github className="h-4 w-4" strokeWidth={1.75} />
              GitHub
            </a>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {STACK_ITEMS.map((item) => (
              <span
                key={item}
                className="rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200 lg:bg-[#F4F4F5] lg:ring-0"
              >
                {item}
              </span>
            ))}
          </div>
        </section>

        {/* Quiet Legal Footer */}
        <div className="flex items-center justify-center gap-5 pt-2 text-xs text-zinc-600">
          <Link to="/privacy" className="hover:text-[#111111] hover:underline">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link to="/terms" className="hover:text-[#111111] hover:underline">
            Terms of Service
          </Link>
        </div>
      </main>
    </div>
  );
}
