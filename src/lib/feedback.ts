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

export function playTonePreview(choice: AlertToneChoice): void {
  vibrate(choice === 'vibrate' ? [14, 45, 14] : 12);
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

/** Synced haptic + optional subtle UI audio feedback for core Billio moments. */
export function triggerFeedback(kind: 'tap' | 'swipe' | 'success' | 'warning'): void {
  const prefs = loadFeedbackPrefs();

  if (kind === 'tap') {
    vibrate(8);
    return;
  }
  if (kind === 'swipe') {
    vibrate(10);
    return;
  }
  if (kind === 'warning') {
    vibrate([12, 40, 14]);
    return;
  }

  // kind === 'success'
  vibrate([12, 30, 16]);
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
