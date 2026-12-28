import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type AlertToneChoice = 'chime' | 'ping' | 'vibrate';

export interface FeedbackPrefs {
  tone: AlertToneChoice;
  hapticsEnabled: boolean;
  uiSoundsEnabled: boolean;
  quietHoursEnabled: boolean;
}

const PREFS_KEY = 'billio_feedback_prefs_v1';

const DEFAULT_PREFS: FeedbackPrefs = {
  tone: 'chime',
  hapticsEnabled: true,
  uiSoundsEnabled: true,
  quietHoursEnabled: true,
};

/** True when the current device can actually vibrate / trigger native haptics. */
export function isHapticsSupported(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  const isAndroidMobile = /android/.test(ua);
  // Only Android mobile browsers and native Capacitor builds truly support haptics;
  // iOS Safari blocks Vibration API and desktop browsers have no vibration motor.
  return isAndroidMobile && typeof navigator.vibrate === 'function';
}

export function loadFeedbackPrefs(): FeedbackPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<FeedbackPrefs>;
    return {
      tone: parsed.tone === 'ping' || parsed.tone === 'vibrate' ? parsed.tone : 'chime',
      hapticsEnabled: parsed.hapticsEnabled ?? true,
      uiSoundsEnabled: parsed.uiSoundsEnabled ?? true,
      quietHoursEnabled: parsed.quietHoursEnabled ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveFeedbackPrefs(prefs: FeedbackPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function vibrate(pattern: number | number[]): void {
  const prefs = loadFeedbackPrefs();
  if (!prefs.hapticsEnabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // non-fatal
  }
}

function nativeHaptic(kind: 'tap' | 'swipe' | 'success' | 'warning'): void {
  const prefs = loadFeedbackPrefs();
  if (!prefs.hapticsEnabled) return;
  if (Capacitor.isNativePlatform()) {
    try {
      if (kind === 'tap') {
        void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      } else if (kind === 'swipe') {
        void Haptics.selectionStart().catch(() => {});
        void Haptics.selectionChanged().catch(() => {});
        void Haptics.selectionEnd().catch(() => {});
      } else if (kind === 'success') {
        void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
      } else {
        void Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
      }
    } catch {
      // non-fatal
    }
    return;
  }
  if (!isHapticsSupported()) return;
  if (kind === 'tap') vibrate(10);
  else if (kind === 'swipe') vibrate(12);
  else if (kind === 'warning') vibrate([14, 40, 16]);
  else vibrate([14, 30, 18]);
}

export function playTonePreview(choice: AlertToneChoice): void {
  nativeHaptic(choice === 'vibrate' ? 'warning' : 'tap');
  if (choice === 'vibrate') return;
  try {
    const src = choice === 'ping' ? '/sounds/billio_admin.mp3' : '/sounds/billio_receipt.wav';
    const audio = new Audio(src);
    audio.volume = 0.75;
    void audio.play().catch(() => {});
  } catch {
    // non-fatal
  }
}

/** Synced native/web haptic + optional subtle UI audio feedback for core Billio moments. */
export function triggerFeedback(kind: 'tap' | 'swipe' | 'success' | 'warning'): void {
  const prefs = loadFeedbackPrefs();
  nativeHaptic(kind);

  if (kind !== 'success') return;

  if (prefs.uiSoundsEnabled && prefs.tone !== 'vibrate') {
    try {
      const src = prefs.tone === 'ping' ? '/sounds/billio_admin.mp3' : '/sounds/billio_receipt.wav';
      const audio = new Audio(src);
      audio.volume = 0.55;
      void audio.play().catch(() => {});
    } catch {
      // non-fatal
    }
  }
}
