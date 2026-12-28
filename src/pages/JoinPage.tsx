import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, ArrowRight } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate } from 'react-router-dom';
import { BillioLogo } from '@/components/BillioLogo';
import { detectClientOS, isNativePlatform, isStandalonePwa } from '@/lib/platform';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { AndroidVersionConfig } from '@/types/billio';

export function JoinPage() {
  const navigate = useNavigate();
  const os = detectClientOS();
  const standalone = isStandalonePwa();
  const [apkConfig, setApkConfig] = useState<AndroidVersionConfig | null>(null);
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/join` : 'https://billio.app/join';

  useEffect(() => {
    if (isNativePlatform()) {
      navigate('/', { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('app_config')
      .select('value')
      .eq('key', 'android_version')
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value) setApkConfig(data.value as AndroidVersionConfig);
      });
  }, []);

  const apkUrl = apkConfig?.apk_url || '#';
  const hasRealApk = Boolean(
    apkConfig?.apk_url &&
      apkConfig.apk_url.startsWith('https://') &&
      !apkConfig.apk_url.includes('example.com')
  );

  return (
    <div className="obsidian-canvas transition-dissolve flex min-h-screen flex-col justify-between text-white">
      {/* Top dark canvas */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-12 pb-8 text-center safe-top">
        <BillioLogo size={84} className="mb-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]" />
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">Billio</h1>
        <p className="mt-2 max-w-xs text-sm text-zinc-400">
          Instant receipts, dispatch updates, and order tracking from your book distributor.
        </p>

        {os === 'android' && (
          <div className="mt-8 w-full max-w-xs space-y-4">
            <a
              href={apkUrl}
              target={hasRealApk ? '_blank' : undefined}
              rel="noreferrer"
              onClick={(e) => {
                if (!hasRealApk) {
                  e.preventDefault();
                  navigate('/');
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-4 text-sm font-semibold text-[#09090B] transition-transform active:scale-[0.98]"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              Download Billio (.apk)
            </a>
            {apkConfig?.min_version && (
              <p className="tabular-mono text-xs text-zinc-500">v{apkConfig.min_version} · Android</p>
            )}
            <div className="obsidian-ring rounded-2xl bg-[#141417]/80 p-4 text-left text-xs text-zinc-300">
              <p className="font-medium text-white">2-Step Install</p>
              <ol className="mt-2 space-y-1.5 text-zinc-400">
                <li>1. Open the downloaded <span className="tabular-mono text-zinc-200">billio.apk</span> file.</li>
                <li>2. Allow &ldquo;Install unknown apps&rdquo; if prompted, then sign in with Google.</li>
              </ol>
            </div>
          </div>
        )}

        {os === 'desktop' && (
          <div className="mt-8 flex flex-col items-center gap-4">
            <div className="rounded-3xl bg-white p-4 shadow-2xl">
              <QRCodeSVG value={shareUrl} size={172} bgColor="#FFFFFF" fgColor="#09090B" />
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Smartphone className="h-4 w-4" strokeWidth={1.5} />
              <span>Scan with your phone to install Billio</span>
            </div>
          </div>
        )}

        {os === 'ios' && standalone && (
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-8 flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-[#09090B]"
          >
            Open Billio
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 text-xs text-zinc-400 underline-offset-4 hover:text-white hover:underline"
        >
          Continue in browser
        </button>
      </div>

      {/* Bottom white sheet (prominent for iOS Safari) */}
      {os === 'ios' && !standalone && (
        <div className="rounded-t-[32px] bg-white px-6 pb-8 pt-6 text-[#111111] safe-bottom">
          <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-zinc-200" />
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Install on iPhone</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Add Billio to your Home Screen first, then sign in once inside the app (iPhone keeps Chrome and Home Screen logins separate).
          </p>
          <div className="mt-5 space-y-2.5">
            <div className="flex items-center gap-3 rounded-2xl bg-[#F4F4F5] p-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#09090B] text-white">
                <Share className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div className="text-sm">
                <span className="font-medium">1. Tap Share in Safari / Chrome</span>
                <p className="text-xs text-zinc-500">No need to log in yet</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-[#F4F4F5] p-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#09090B] text-white">
                <PlusSquare className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div className="text-sm">
                <span className="font-medium">2. Add to Home Screen</span>
                <p className="text-xs text-zinc-500">Open Billio from your Home Screen &amp; sign in once</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
