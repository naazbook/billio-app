import { useEffect, useState } from 'react';
import { ObsidianArcs } from '@/components/ObsidianArcs';

const SESSION_KEY = 'billio_splash_played_v1';

export function SplashScreen() {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !sessionStorage.getItem(SESSION_KEY);
  });
  const [fading, setFading] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const dismiss = () => {
    if (fading) return;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setFading(true);
    setTimeout(() => setVisible(false), 300);
  };

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(dismiss, 3400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      onClick={dismiss}
      role="presentation"
      className={`obsidian-emerald-card fixed inset-0 z-[100] flex items-center justify-center transition-opacity duration-300 ease-out ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <ObsidianArcs />
      <img
        src="/billio-splash-2732.png"
        alt="Billio"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover sm:mx-auto sm:max-w-md sm:rounded-[40px]"
      />
      <video
        src="/billio-splash-transition.mp4"
        poster="/billio-splash-2732.png"
        autoPlay
        muted
        playsInline
        preload="auto"
        onCanPlay={() => setVideoReady(true)}
        onEnded={dismiss}
        onError={dismiss}
        className={`relative z-10 h-full w-full object-cover transition-opacity duration-200 sm:max-w-md sm:rounded-[40px] ${
          videoReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <button
        type="button"
        onClick={dismiss}
        aria-label="Skip intro"
        className="tabular-mono absolute bottom-8 z-20 rounded-full bg-white/10 px-3.5 py-1.5 text-[10px] uppercase tracking-widest text-zinc-200 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 safe-bottom"
      >
        Tap to skip
      </button>
    </div>
  );
}
