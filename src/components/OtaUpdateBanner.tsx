import { Loader2, Sparkles, RefreshCw, X } from 'lucide-react';
import { useOtaUpdate } from '@/hooks/useOtaUpdate';

/**
 * Subtle global pill that appears ONLY while actively pulling an Android OTA bundle
 * or when a Service Worker update is genuinely waiting on Web/PWA.
 * Always dismissible so it can never trap the user with a spinner.
 */
export function OtaUpdateBanner() {
  const { status, message, dismiss, applyUpdate } = useOtaUpdate(true);

  if (status !== 'downloading' && status !== 'applying') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="transition-fade-scale fixed inset-x-0 top-3 z-[90] flex justify-center px-4 safe-top pointer-events-none"
    >
      <div className="obsidian-ring pointer-events-auto inline-flex items-center gap-2.5 rounded-full bg-[#09090B]/95 px-4 py-2 text-xs font-medium text-[#D1FADF] shadow-[0_14px_36px_rgba(0,0,0,0.45)] backdrop-blur-md">
        {status === 'downloading' ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#4ADE80]" strokeWidth={2} />
        ) : (
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" strokeWidth={2} />
        )}
        <span className="truncate max-w-[210px]">{message || 'Updating Billio...'}</span>
        {status === 'applying' && (
          <button
            type="button"
            onClick={applyUpdate}
            className="ml-0.5 inline-flex items-center gap-1 rounded-full bg-[#D1FADF] px-2.5 py-0.5 text-[10px] font-semibold text-[#09090B]"
          >
            <RefreshCw className="h-2.5 w-2.5" />
            Reload
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss update banner"
          className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3 w-3" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
