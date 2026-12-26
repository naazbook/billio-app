import { useEffect, useState } from 'react';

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
    // Safety fallback timer in case video autoplay is blocked on low-power mode
    const timer = setTimeout(dismiss, 3400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      onClick={dismiss}
      role="presentation"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#09090B] transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <video
        src="/billio-splash-transition.mp4"
        poster="/billio-splash-2732.png"
        autoPlay
        muted
        playsInline
        onEnded={dismiss}
        onError={dismiss}
        className="h-full w-full object-cover sm:max-w-md sm:rounded-[40px]"
      />
    </div>
  );
}
