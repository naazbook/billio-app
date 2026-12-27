import { Bell, LogOut, Share2, Shield, CheckCircle2, Smartphone, Volume2, Moon, Vibrate, Trash2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminDesktopShell } from '@/components/AdminDesktopShell';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { useSwipeTabs } from '@/hooks/useGestures';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { clearOfflineCache } from '@/lib/offlineCache';
import { supabase } from '@/lib/supabase';
import {
  loadFeedbackPrefs,
  playTonePreview,
  saveFeedbackPrefs,
  triggerFeedback,
  type AlertToneChoice,
  type FeedbackPrefs,
} from '@/lib/feedback';
import { APP_VERSION } from '@/types/billio';

const TONE_OPTIONS: Array<{ id: AlertToneChoice; label: string; desc: string }> = [
  { id: 'chime', label: 'Chime', desc: 'Crisp bill bell' },
  { id: 'ping', label: 'Soft Ping', desc: 'Warm two-note' },
  { id: 'vibrate', label: 'Vibrate', desc: 'Silent buzz' },
];

export function ProfilePage() {
  const { profile, user, signOut } = useAuth();
  const navigate = useNavigate();
  const { state: pushState, errorMessage: pushError, registerPush } = usePushNotifications(
    user?.id,
    (url) => navigate(url)
  );
  const [copied, setCopied] = useState(false);
  const [previewPulse, setPreviewPulse] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<FeedbackPrefs>(() => loadFeedbackPrefs());

  const isAdmin = profile?.role === 'admin';
  const dockMode = isAdmin ? 'admin' : 'buyer';
  const { swipeStyle, swipeHandlers } = useSwipeTabs(
    () => navigate(dockMode === 'admin' ? '/admin/buyers' : '/buyer'),
    undefined
  );

  const initials = (profile?.shop_name || profile?.full_name || profile?.email || 'U')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const updatePrefs = (patch: Partial<FeedbackPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveFeedbackPrefs(next);
      return next;
    });
  };

  const triggerPreview = (tone: AlertToneChoice) => {
    playTonePreview(tone);
    setPreviewPulse(false);
    requestAnimationFrame(() => setPreviewPulse(true));
    setTimeout(() => setPreviewPulse(false), 700);
  };

  const shareLink = typeof window !== 'undefined' ? `${window.location.origin}/join` : '/join';

  const handleCopyShare = async () => {
    triggerFeedback('tap');
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      navigate('/join');
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const { error: fnErr } = await supabase.functions.invoke('delete-account', {
        headers: sess.session?.access_token
          ? { Authorization: `Bearer ${sess.session.access_token}` }
          : undefined,
      });
      if (fnErr) throw fnErr;
      await clearOfflineCache();
      await signOut();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete account right now.');
      setDeleting(false);
    }
  };

  const content = (
    <div
      {...swipeHandlers}
      style={swipeStyle}
      className={`transition-dissolve flex min-h-screen flex-col bg-white text-[#111111] ${
        isAdmin ? 'lg:bg-[#F4F4F5]' : 'lg:mx-auto lg:my-6 lg:min-h-[820px] lg:max-w-lg lg:overflow-hidden lg:rounded-[40px] lg:shadow-2xl'
      }`}
    >
      <div className="px-2 pt-2 safe-top lg:px-8 lg:pt-7">
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[40px] px-6 pt-7 pb-8 text-white shadow-[0_20px_50px_rgba(0,0,0,0.24)] lg:rounded-3xl lg:shadow-none">
          <ObsidianArcs />
          <div className="relative z-10 flex items-center gap-4">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="obsidian-ring h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#1C2F27] text-xl font-semibold text-[#D1FADF] ring-1 ring-white/15">
                {initials}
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
                  {profile?.role === 'admin' ? 'Admin' : 'Buyer'}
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

      <main className="flex-1 bg-white px-5 pb-28 pt-5 text-[#111111] lg:bg-transparent lg:px-8 lg:pb-10 lg:pt-6">
        <div className={`mx-auto max-w-md space-y-3 ${isAdmin ? 'lg:grid lg:max-w-none lg:grid-cols-2 lg:gap-5 lg:space-y-0' : ''}`}>
          {/* Column 1 */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                void registerPush();
              }}
              className="press-tactile flex w-full items-center justify-between rounded-2xl bg-[#F4F4F5] p-4 text-left lg:bg-white lg:ring-1 lg:ring-zinc-200"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#09090B] text-[#D1FADF]">
                  <Bell className="h-4 w-4" strokeWidth={1.6} />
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
              <p className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs text-[#92400E]">{pushError}</p>
            )}

            {/* Alert Tone Preview & Picker */}
            <div className="rounded-2xl bg-[#F4F4F5] p-4 lg:bg-white lg:ring-1 lg:ring-zinc-200">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-[#09090B]" strokeWidth={1.75} />
                  <div>
                    <p className="text-sm font-semibold leading-tight">Alert Tone</p>
                    <p className="text-[10px] text-zinc-500">In-app preview &amp; feedback</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => triggerPreview(prefs.tone)}
                  className={`press-tactile rounded-full bg-[#09090B] px-3 py-1 text-[11px] font-semibold text-[#D1FADF] ${
                    previewPulse ? 'tone-ripple' : ''
                  }`}
                >
                  Preview
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {TONE_OPTIONS.map((opt) => {
                  const active = prefs.tone === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        updatePrefs({ tone: opt.id });
                        triggerPreview(opt.id);
                      }}
                      className={`press-tactile rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-[#09090B] text-white'
                          : 'bg-white text-[#111111] ring-1 ring-zinc-300 hover:ring-zinc-400'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className={`text-[10px] ${active ? 'text-[#4ADE80]' : 'text-zinc-500'}`}>
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 space-y-2.5 border-t border-zinc-200 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !prefs.hapticsEnabled;
                    updatePrefs({ hapticsEnabled: next });
                    if (next) triggerFeedback('tap');
                  }}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
                    <Vibrate className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Haptic feedback
                  </span>
                  <span
                    className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                      prefs.hapticsEnabled ? 'bg-[#22C55E]' : 'bg-zinc-300'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white transition-transform ${
                        prefs.hapticsEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback('tap');
                    updatePrefs({ quietHoursEnabled: !prefs.quietHoursEnabled });
                  }}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
                    <Moon className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Quiet hours (10 PM – 8 AM IST · saved locally)
                  </span>
                  <span
                    className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                      prefs.quietHoursEnabled ? 'bg-[#22C55E]' : 'bg-zinc-300'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white transition-transform ${
                        prefs.quietHoursEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Column 2 */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleCopyShare}
              className="press-tactile flex w-full items-center justify-between rounded-2xl bg-[#F4F4F5] p-4 text-left lg:bg-white lg:ring-1 lg:ring-zinc-200"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#09090B] ring-1 ring-zinc-200">
                  <Share2 className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="text-sm font-semibold">Share Billio Link</p>
                  <p className="tabular-mono text-xs text-zinc-500">
                    {copied ? 'Copied /join link!' : '/join — QR & install instructions'}
                  </p>
                </div>
              </div>
            </button>

            <div className="flex items-center justify-between rounded-2xl bg-[#F4F4F5] p-4 lg:bg-white lg:ring-1 lg:ring-zinc-200">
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
                triggerFeedback('warning');
                await signOut();
                navigate('/');
              }}
              className="press-tactile flex w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-5 py-4 text-sm font-semibold text-white"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              Sign Out
            </button>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 text-xs text-zinc-600">
              <Link to="/about" className="font-medium text-[#111111] hover:underline">
                About &amp; Updates · Arif
              </Link>
              <span>·</span>
              <Link to="/privacy" className="hover:text-[#111111] hover:underline">
                Privacy
              </Link>
              <span>·</span>
              <Link to="/terms" className="hover:text-[#111111] hover:underline">
                Terms
              </Link>
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2]/60"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                Delete Account
              </button>
            ) : (
              <div className="transition-fade-scale rounded-2xl border border-[#EF4444]/35 bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
                <p className="font-semibold">Permanently delete your account?</p>
                <p className="mt-1 text-[#B91C1C]">
                  This removes your profile, push tokens, and receipt links. This cannot be undone.
                </p>
                {deleteError && <p className="mt-2 font-medium text-[#991B1B]">{deleteError}</p>}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteAccount}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      setDeleteError(null);
                    }}
                    className="rounded-full bg-white px-4 py-2 text-xs font-medium text-zinc-700 ring-1 ring-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <div className={isAdmin ? 'lg:hidden' : ''}>
        <FloatingDock mode={dockMode} />
      </div>
    </div>
  );

  return isAdmin ? <AdminDesktopShell>{content}</AdminDesktopShell> : content;
}
