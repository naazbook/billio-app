import { Bell, LogOut, Share2, Shield, CheckCircle2, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { APP_VERSION } from '@/types/billio';

export function ProfilePage() {
  const { profile, user, signOut } = useAuth();
  const navigate = useNavigate();
  const { state: pushState, errorMessage: pushError, registerPush } = usePushNotifications(
    user?.id,
    (url) => navigate(url)
  );
  const [copied, setCopied] = useState(false);

  const shareLink = typeof window !== 'undefined' ? `${window.location.origin}/join` : '/join';

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      navigate('/join');
    }
  };

  const dockMode = profile?.role === 'admin' ? 'admin' : 'buyer';

  return (
    <div className="transition-dissolve flex min-h-screen flex-col bg-white text-[#111111]">
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[40px] px-6 pt-7 pb-8 text-white shadow-[0_20px_50px_rgba(0,0,0,0.24)]">
          <ObsidianArcs />
          <div className="relative z-10 flex items-center gap-4">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="obsidian-ring h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1C2F27] text-xl font-semibold text-[#D1FADF] ring-1 ring-white/15">
                {(profile?.full_name || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold tracking-[-0.02em]">
                {profile?.shop_name || profile?.full_name || 'Billio User'}
              </h1>
              <p className="truncate text-xs text-zinc-300">{profile?.email}</p>
              <div className="mt-2 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#D1FADF] ring-1 ring-[#22C55E]/25">
                  <Shield className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  {profile?.role || 'buyer'}
                </span>
                {profile?.zone && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-zinc-200">
                    {profile.zone}
                  </span>
                )}
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="mx-auto mt-3.5 h-1 w-10 rounded-full bg-[#111111]/60" />

      <main className="flex-1 bg-white px-5 pb-28 pt-5 text-[#111111]">
        <div className="mx-auto max-w-md space-y-3">
          {/* Push Notifications */}
          <button
            type="button"
            onClick={() => registerPush()}
            className="flex w-full items-center justify-between rounded-2xl bg-[#F4F4F5] p-4 text-left"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#09090B] text-white">
                <Bell className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div>
                <p className="text-sm font-semibold">Push Notifications</p>
                <p className="text-xs text-zinc-500">
                  {pushState === 'enabled'
                    ? 'Active on this device'
                    : pushState === 'denied'
                      ? 'Blocked in browser/OS settings'
                      : 'Tap to enable instant receipt alerts'}
                </p>
              </div>
            </div>
            {pushState === 'enabled' && (
              <CheckCircle2 className="h-5 w-5 text-[#22C55E]" strokeWidth={1.75} />
            )}
          </button>

          {pushError && (
            <p className="rounded-xl bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#B45309]">{pushError}</p>
          )}

          {/* Share / Install Link */}
          <button
            type="button"
            onClick={handleCopyShare}
            className="flex w-full items-center justify-between rounded-2xl bg-[#F4F4F5] p-4 text-left"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#09090B] ring-1 ring-zinc-200">
                <Share2 className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div>
                <p className="text-sm font-semibold">Share Billio Link</p>
                <p className="tabular-mono text-xs text-zinc-500">
                  {copied ? 'Copied /join link!' : '/join — APK & iOS PWA install'}
                </p>
              </div>
            </div>
          </button>

          {/* App Version */}
          <div className="flex items-center justify-between rounded-2xl bg-[#F4F4F5] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#09090B] ring-1 ring-zinc-200">
                <Smartphone className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div>
                <p className="text-sm font-semibold">App Version</p>
                <p className="tabular-mono text-xs text-zinc-500">Billio v{APP_VERSION}</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-5 py-4 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            Sign Out
          </button>
        </div>
      </main>

      <FloatingDock mode={dockMode} />
    </div>
  );
}
