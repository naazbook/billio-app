import {
  Bell,
  ChevronRight,
  ChevronDown,
  Globe,
  Heart,
  HelpCircle,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Shield,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  Loader2,
  Volume2,
  Vibrate,
  BarChart3,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminDesktopShell } from '@/components/AdminDesktopShell';
import { resetAllCoachTours } from '@/components/CoachTip';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { useSwipeTabs } from '@/hooks/useGestures';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { clearOfflineCache } from '@/lib/offlineCache';
import { supabase } from '@/lib/supabase';
import { getSavedTheme, toggleThemeWithReveal, type BillioTheme } from '@/lib/theme';
import {
  isHapticsSupported,
  loadFeedbackPrefs,
  playTonePreview,
  saveFeedbackPrefs,
  triggerFeedback,
  type AlertToneChoice,
  type FeedbackPrefs,
} from '@/lib/feedback';
import { APP_VERSION } from '@/types/billio';

const TONE_OPTIONS: Array<{ id: AlertToneChoice; label: string; desc: string }> = [
  { id: 'chime', label: 'Chime', desc: 'Crisp bell' },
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

  const [theme, setTheme] = useState<BillioTheme>(() => getSavedTheme());
  const [openSection, setOpenSection] = useState<'notifications' | 'privacy' | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewPulse, setPreviewPulse] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<FeedbackPrefs>(() => loadFeedbackPrefs());

  const hapticsSupported = isHapticsSupported();
  const visibleToneOptions = hapticsSupported
    ? TONE_OPTIONS
    : TONE_OPTIONS.filter((opt) => opt.id !== 'vibrate');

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

  const handleThemeToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: BillioTheme = theme === 'dark' ? 'light' : 'dark';
    triggerFeedback('tap');
    setTheme(next);
    toggleThemeWithReveal(next, e);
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

  const handleReplayGuide = () => {
    triggerFeedback('tap');
    resetAllCoachTours();
    navigate(isAdmin ? '/admin' : '/buyer');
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
      className={`obsidian-emerald-card transition-dissolve flex min-h-screen flex-col text-white ${
        isAdmin ? '' : 'lg:mx-auto lg:my-6 lg:min-h-[820px] lg:max-w-lg lg:overflow-hidden lg:rounded-[40px] lg:shadow-2xl'
      }`}
    >
      <div className="relative overflow-hidden px-5 pb-32 pt-8 safe-top lg:px-8 lg:pb-12">
        <ObsidianArcs />

        <div className="relative z-10 mx-auto max-w-md space-y-5 lg:max-w-2xl">
          {/* Centered Profile Hero (matches reference layout cleanly) */}
          <header className="flex flex-col items-center text-center">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="h-24 w-24 rounded-full object-cover ring-2 ring-[#6EE7B7]/35 shadow-[0_14px_38px_rgba(0,0,0,0.5)]"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#1C4534] to-[#0D1E18] text-3xl font-semibold text-[#D1FADF] ring-2 ring-[#6EE7B7]/35 shadow-[0_14px_38px_rgba(0,0,0,0.5)]">
                {initials}
              </div>
            )}

            <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-white">
              {profile?.shop_name || profile?.full_name || 'Billio User'}
            </h1>
            <p className="mt-0.5 text-sm text-[#9FB0A8]">{profile?.email}</p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4ADE80]/30 bg-[#22C55E]/15 px-3 py-1 text-xs font-medium text-[#86EFAC]">
                <Shield className="h-3.5 w-3.5" strokeWidth={1.75} />
                {isAdmin ? 'Admin' : 'Buyer'}
              </span>
              {profile?.zone && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-zinc-200">
                  <MapPin className="h-3.5 w-3.5 text-zinc-300" strokeWidth={1.75} />
                  {profile.zone}
                </span>
              )}
            </div>
          </header>

          {/* Highlighted Account Overview Card */}
          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              navigate(isAdmin ? '/admin' : '/buyer');
            }}
            className="emerald-highlight-card press-tactile flex w-full items-center gap-4 rounded-3xl px-5 py-4 text-left shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#22C55E]/15 text-[#4ADE80]">
              <BarChart3 className="h-5 w-5" strokeWidth={1.9} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">Account Overview</p>
              <p className="text-xs text-[#9FB0A8]">
                {isAdmin ? 'Dispatches, buyers & monthly totals' : 'Receipts, monthly spend & confirmations'}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
          </button>

          {/* Grouped App Settings List Card */}
          <section className="space-y-2.5">
            <h2 className="px-1 text-base font-semibold tracking-[-0.02em] text-white">
              App Settings
            </h2>

            <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0E1412]/85 backdrop-blur-md">
              {/* Row 1: Notifications (collapsible) */}
              <div className="border-b border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback('tap');
                    setOpenSection((s) => (s === 'notifications' ? null : 'notifications'));
                  }}
                  className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#22C55E]/12 text-[#6EE7B7]">
                    <Bell className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">Notifications</p>
                    <p className="text-xs text-[#8D9F97]">
                      {pushState === 'enabled' ? 'Alerts active on this device' : 'Manage alerts, tones & feedback'}
                    </p>
                  </div>
                  {pushState === 'enabled' && (
                    <span className="rounded-full bg-[#22C55E]/18 px-2 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                      On
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                      openSection === 'notifications' ? 'rotate-180' : ''
                    }`}
                    strokeWidth={1.75}
                  />
                </button>

                {openSection === 'notifications' && (
                  <div className="space-y-3 border-t border-white/[0.06] bg-black/25 px-4 py-4">
                    <button
                      type="button"
                      onClick={() => {
                        triggerFeedback('tap');
                        void registerPush();
                      }}
                      className="press-tactile flex w-full items-center justify-between rounded-2xl border border-[#4ADE80]/25 bg-[#22C55E]/10 px-4 py-3 text-left"
                    >
                      <span className="text-xs font-semibold text-[#D1FADF]">
                        {pushState === 'enabled'
                          ? 'Push alerts enabled — tap to re-sync'
                          : pushState === 'denied'
                            ? 'Blocked in browser / OS settings'
                            : 'Enable instant receipt alerts'}
                      </span>
                      <span className="text-[11px] font-semibold text-[#6EE7B7]">
                        {pushState === 'enabled' ? 'Active' : 'Enable'}
                      </span>
                    </button>

                    {pushError && (
                      <p className="rounded-xl bg-[#F59E0B]/15 px-3 py-2 text-[11px] text-[#FCD34D]">
                        {pushError}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-200">
                        <Volume2 className="h-3.5 w-3.5 text-[#6EE7B7]" strokeWidth={1.75} />
                        Alert Tone
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerPreview(prefs.tone)}
                        className={`rounded-full bg-[#D1FADF] px-3 py-1 text-[10px] font-semibold text-[#09090B] ${
                          previewPulse ? 'tone-ripple' : ''
                        }`}
                      >
                        Preview
                      </button>
                    </div>

                    <div className={`grid gap-2 ${visibleToneOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                      {visibleToneOptions.map((opt) => {
                        const active = prefs.tone === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              updatePrefs({ tone: opt.id });
                              triggerPreview(opt.id);
                            }}
                            className={`press-tactile rounded-xl px-2.5 py-2 text-left transition-colors ${
                              active
                                ? 'bg-[#D1FADF] text-[#09090B]'
                                : 'bg-white/[0.05] text-zinc-200 ring-1 ring-white/10'
                            }`}
                          >
                            <p className="text-[11px] font-semibold">{opt.label}</p>
                            <p className={`text-[10px] ${active ? 'text-[#065F46]' : 'text-[#8D9F97]'}`}>
                              {opt.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2.5 border-t border-white/[0.06] pt-3">
                      {hapticsSupported ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = !prefs.hapticsEnabled;
                            updatePrefs({ hapticsEnabled: next });
                            if (next) triggerFeedback('tap');
                          }}
                          className="flex w-full items-center justify-between text-left"
                        >
                          <span className="inline-flex items-center gap-2 text-xs text-zinc-200">
                            <Vibrate className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.6} />
                            Haptic feedback
                          </span>
                          <span
                            className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                              prefs.hapticsEnabled ? 'bg-[#22C55E]' : 'bg-white/20'
                            }`}
                          >
                            <span
                              className={`h-4 w-4 rounded-full bg-white transition-transform ${
                                prefs.hapticsEnabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </span>
                        </button>
                      ) : (
                        <p className="flex items-center gap-2 text-[11px] text-[#8D9F97]">
                          <Vibrate className="h-3.5 w-3.5 shrink-0 opacity-60" strokeWidth={1.6} />
                          Vibration disabled automatically on this device/browser.
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => updatePrefs({ uiSoundsEnabled: !prefs.uiSoundsEnabled })}
                        className="flex w-full items-center justify-between text-left"
                      >
                        <span className="inline-flex items-center gap-2 text-xs text-zinc-200">
                          <Volume2 className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.6} />
                          In-app success sounds
                        </span>
                        <span
                          className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                            prefs.uiSoundsEnabled ? 'bg-[#22C55E]' : 'bg-white/20'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              prefs.uiSoundsEnabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => updatePrefs({ quietHoursEnabled: !prefs.quietHoursEnabled })}
                        className="flex w-full items-center justify-between text-left"
                      >
                        <span className="inline-flex items-center gap-2 text-xs text-zinc-200">
                          <Moon className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.6} />
                          Quiet hours (10 PM – 8 AM)
                        </span>
                        <span
                          className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                            prefs.quietHoursEnabled ? 'bg-[#22C55E]' : 'bg-white/20'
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
                )}
              </div>

              {/* Row 2: Appearance (Theme toggle with circular expanding reveal!) */}
              <div className="flex items-center gap-3.5 border-b border-white/[0.07] px-4 py-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white">
                  {theme === 'dark' ? (
                    <Moon className="h-5 w-5 text-[#6EE7B7]" strokeWidth={1.75} />
                  ) : (
                    <Sun className="h-5 w-5 text-[#FCD34D]" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">Appearance</p>
                  <p className="text-xs text-[#8D9F97]">Choose your theme</p>
                </div>
                <button
                  type="button"
                  onClick={handleThemeToggle}
                  aria-label="Toggle light or dark theme"
                  className="press-tactile inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.12]"
                >
                  {theme === 'dark' ? (
                    <>
                      <Moon className="h-3.5 w-3.5 text-[#6EE7B7]" strokeWidth={1.9} />
                      Dark
                    </>
                  ) : (
                    <>
                      <Sun className="h-3.5 w-3.5 text-[#FCD34D]" strokeWidth={1.9} />
                      Light
                    </>
                  )}
                </button>
              </div>

              {/* Row 3: Quick Guide Replay */}
              <button
                type="button"
                onClick={handleReplayGuide}
                className="flex w-full items-center gap-3.5 border-b border-white/[0.07] px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white">
                  <Sparkles className="h-5 w-5 text-[#6EE7B7]" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">Quick Guide</p>
                  <p className="text-xs text-[#8D9F97]">Replay first-time walkthrough tips</p>
                </div>
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-zinc-200">
                  Replay
                </span>
              </button>

              {/* Row 4: Share / Invite */}
              <button
                type="button"
                onClick={() => void handleCopyShare()}
                className="flex w-full items-center gap-3.5 border-b border-white/[0.07] px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white">
                  <Globe className="h-5 w-5" strokeWidth={1.65} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">Share Billio</p>
                  <p className="text-xs text-[#8D9F97]">
                    {copied ? 'Install link copied!' : 'Copy APK & iPhone install link'}
                  </p>
                </div>
                <Share2 className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
              </button>

              {/* Row 5: Privacy & Security (collapsible) */}
              <div className="border-b border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback('tap');
                    setOpenSection((s) => (s === 'privacy' ? null : 'privacy'));
                  }}
                  className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white">
                    <Lock className="h-5 w-5" strokeWidth={1.65} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">Privacy &amp; Security</p>
                    <p className="text-xs text-[#8D9F97]">Your data, policy &amp; account</p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                      openSection === 'privacy' ? 'rotate-180' : ''
                    }`}
                    strokeWidth={1.75}
                  />
                </button>

                {openSection === 'privacy' && (
                  <div className="space-y-3 border-t border-white/[0.06] bg-black/25 px-4 py-4">
                    <div className="flex gap-2">
                      <Link
                        to="/privacy"
                        className="flex-1 rounded-xl bg-white/[0.06] px-3 py-2.5 text-center text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                      >
                        Privacy Policy
                      </Link>
                      <Link
                        to="/terms"
                        className="flex-1 rounded-xl bg-white/[0.06] px-3 py-2.5 text-center text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                      >
                        Terms of Service
                      </Link>
                    </div>

                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EF4444]/15 px-3 py-2.5 text-xs font-semibold text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Delete Account
                      </button>
                    ) : (
                      <div className="space-y-2 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3">
                        <p className="text-xs text-[#FECACA]">
                          Permanently delete your Billio account and profile data?
                        </p>
                        {deleteError && <p className="text-[11px] text-[#FCA5A5]">{deleteError}</p>}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => void handleDeleteAccount()}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {deleting ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Row 6: Help & Support / About */}
              <Link
                to="/about"
                className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white">
                  <HelpCircle className="h-5 w-5" strokeWidth={1.65} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">Help &amp; Developer</p>
                  <p className="text-xs text-[#8D9F97]">About Billio &amp; Arif</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
              </Link>
            </div>
          </section>

          {/* Bottom Emerald Tribute Banner (matches reference layout) */}
          <Link
            to="/about"
            className="emerald-tribute-card press-tactile flex w-full items-center gap-3.5 rounded-3xl px-5 py-4 text-left"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#22C55E]/15 text-[#6EE7B7]">
              <Heart className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">Made with care for Billio</p>
              <p className="text-xs text-[#A3B9AF]">Smarter Dispatch. Better Control.</p>
            </div>
          </Link>

          {/* Sign Out + Version */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                void signOut();
              }}
              className="press-tactile flex w-full items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-5 py-3 text-xs font-semibold text-zinc-200 hover:bg-white/[0.1]"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              Sign Out
            </button>
            <p className="tabular-mono text-center text-[10px] text-[#7F9189]">
              Billio v{APP_VERSION} · Built by Arif
            </p>
          </div>
        </div>
      </div>

      <FloatingDock mode={dockMode} className={isAdmin ? 'lg:hidden' : ''} />
    </div>
  );

  if (isAdmin) {
    return <AdminDesktopShell>{content}</AdminDesktopShell>;
  }
  return content;
}
