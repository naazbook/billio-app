import { useCallback, useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';

export interface CoachStep {
  id: string;
  title: string;
  body: string;
}

const PREFIX = 'billio_tips_v1_';

export function resetAllCoachTours(): void {
  try {
    localStorage.removeItem(`${PREFIX}buyer`);
    localStorage.removeItem(`${PREFIX}admin`);
    localStorage.removeItem(`${PREFIX}receipt`);
  } catch {
    // ignore storage errors
  }
}

export function useCoachTour(tourKey: 'buyer' | 'admin' | 'receipt', steps: CoachStep[]) {
  const [stepIndex, setStepIndex] = useState<number | null>(null);

  useEffect(() => {
    if (steps.length === 0) {
      setStepIndex(null);
      return;
    }
    try {
      const done = localStorage.getItem(`${PREFIX}${tourKey}`) === 'done';
      if (!done) {
        const timer = setTimeout(() => setStepIndex(0), 650);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore
    }
    return undefined;
  }, [tourKey, steps.length]);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(`${PREFIX}${tourKey}`, 'done');
    } catch {
      // ignore
    }
    setStepIndex(null);
  }, [tourKey]);

  const next = useCallback(() => {
    triggerFeedback('tap');
    setStepIndex((prev) => {
      if (prev === null) return null;
      if (prev + 1 >= steps.length) {
        try {
          localStorage.setItem(`${PREFIX}${tourKey}`, 'done');
        } catch {
          // ignore
        }
        return null;
      }
      return prev + 1;
    });
  }, [steps.length, tourKey]);

  const currentStep = stepIndex !== null ? steps[stepIndex] ?? null : null;

  return {
    currentStep,
    stepNumber: stepIndex !== null ? stepIndex + 1 : 0,
    totalSteps: steps.length,
    isLast: stepIndex !== null && stepIndex + 1 >= steps.length,
    next,
    skip: finish,
  };
}

/**
 * Minimal, non-blocking floating Emerald-Obsidian walkthrough pill for first-time users.
 */
export function CoachTip({
  step,
  stepNumber,
  totalSteps,
  isLast,
  onNext,
  onSkip,
  inline = false,
}: {
  step: CoachStep | null;
  stepNumber: number;
  totalSteps: number;
  isLast: boolean;
  onNext: () => void;
  onSkip: () => void;
  inline?: boolean;
}) {
  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, onSkip]);

  if (!step) return null;

  const card = (
    <div
      role="status"
      aria-live="polite"
      className="transition-fade-scale obsidian-ring pointer-events-auto w-full max-w-sm rounded-3xl bg-[#0B1410]/95 p-4 text-white shadow-[0_18px_48px_rgba(0,0,0,0.45)] backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#22C55E]/15 text-[#6EE7B7] ring-1 ring-[#4ADE80]/30">
          <Sparkles className="h-4 w-4" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-[-0.01em] text-white">{step.title}</p>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip tips"
              className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#B6C7BF]">{step.body}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="tabular-mono text-[10px] font-medium text-[#6EE7B7]">
              {totalSteps > 1 ? `Tip ${stepNumber} of ${totalSteps}` : 'Quick tip'}
            </span>
            <div className="flex items-center gap-2">
              {totalSteps > 1 && !isLast && (
                <button
                  type="button"
                  onClick={onSkip}
                  className="text-[11px] font-medium text-zinc-400 hover:text-white"
                >
                  Skip
                </button>
              )}
              <button
                type="button"
                onClick={onNext}
                className="press-tactile rounded-full bg-[#D1FADF] px-3.5 py-1.5 text-[11px] font-semibold text-[#09090B]"
              >
                {isLast ? 'Got it' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (inline) {
    return <div className="mb-3">{card}</div>;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center px-4">
      {card}
    </div>
  );
}
