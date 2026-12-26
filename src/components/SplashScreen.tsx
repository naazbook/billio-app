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

  const dismiss = () => {
    if (fading) return;
    sessionStorage.setItem(SESSION_KEY, '1');
    setFading(true);
    setTimeout(() => setVisible(false), 320);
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
      className={`obsidian-emerald-card fixed inset-0 z-[100] flex items-center justify-center transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <ObsidianArcs />
      <video
        src="/billio-splash-transition.mp4"
        poster="/billio-splash-2732.png"
        autoPlay
        muted
        playsInline
        onEnded={dismiss}
        onError={dismiss}
        className="relative z-10 h-full w-full object-cover sm:max-w-md sm:rounded-[40px]"
      />
      <span className="tabular-mono pointer-events-none absolute bottom-8 z-20 rounded-full bg-white/10 px-3 py-1 text-[10px] uppercase tracking-widest text-zinc-300 safe-bottom">
        Tap to skip
      </span>
    </div>
  );
}
