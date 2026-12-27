import { Loader2, Sparkles, RefreshCw } from 'lucide-react';
import { useOtaUpdate } from '@/hooks/useOtaUpdate';

/**
 * Subtle global pill that appears only while pulling or applying an OTA web update.
 */
export function OtaUpdateBanner() {
  const { status, message } = useOtaUpdate(true);

  if (status !== 'downloading' && status !== 'applying') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="transition-fade-scale fixed inset-x-0 top-3 z-[90] flex justify-center px-4 safe-top pointer-events-none"
    >
      <div className="obsidian-ring pointer-events-auto inline-flex items-center gap-2.5 rounded-full bg-[#09090B]/95 px-4 py-2.5 text-xs font-medium text-[#D1FADF] shadow-[0_14px_36px_rgba(0,0,0,0.45)] backdrop-blur-md">
        {status === 'downloading' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4ADE80]" strokeWidth={2} />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-[#4ADE80]" strokeWidth={2} />
        )}
        <span>{message || 'Updating Billio...'}</span>
        {status === 'applying' && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#D1FADF] px-2.5 py-0.5 text-[10px] font-semibold text-[#09090B]"
          >
            <RefreshCw className="h-2.5 w-2.5" />
            Reload
          </button>
        )}
      </div>
    </div>
  );
}
