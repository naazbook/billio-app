import { ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApkUpdateCheck } from '@/hooks/useApkUpdateCheck';

export function ApkUpdateBanner() {
  const { updateAvailable, config } = useApkUpdateCheck();
  const navigate = useNavigate();

  if (!updateAvailable) return null;

  return (
    <button
      type="button"
      onClick={() => navigate('/join')}
      className="flex w-full items-center justify-between gap-3 bg-[#F59E0B] px-4 py-2.5 text-left text-xs font-medium text-[#09090B] safe-top"
    >
      <span>
        Update required{config?.min_version ? ` (v${config.min_version})` : ''}. Tap to get the latest Billio APK.
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    </button>
  );
}
