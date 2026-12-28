import { useCallback, useEffect, useState } from 'react';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { compareVersions, isNativeAndroid } from '@/lib/platform';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { APP_VERSION } from '@/types/billio';

export interface WebBundleConfig {
  version: string;
  url: string;
}

export type OtaStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'downloading'
  | 'applying'
  | 'error';

const APPLIED_OTA_KEY = 'billio_applied_ota_version';
const DISMISSED_OTA_KEY = 'billio_dismissed_ota_version';
let readyNotified = false;

function getCurrentEffectiveVersion(): string {
  try {
    const applied = localStorage.getItem(APPLIED_OTA_KEY)?.trim();
    if (applied && compareVersions(applied, APP_VERSION) > 0) return applied;
  } catch {
    // ignore storage errors
  }
  return APP_VERSION;
}

/**
 * Self-hosted updater:
 * - On **Android APK**: checks `app_config.web_bundle` ({ version, url }),
 *   downloads the HTTPS dist.zip via CapacitorUpdater, applies with rollback safety,
 *   and times out cleanly after 25s so a network/GitHub error never spins forever.
 * - On **Web / iOS PWA**: NEVER reads `app_config.web_bundle` (Vercel already serves
 *   the latest build!). Instead, listens strictly to the Service Worker for a genuine
 *   waiting update and clears immediately on reload or dismiss.
 */
export function useOtaUpdate(autoCheck = true) {
  const [status, setStatus] = useState<OtaStatus>('idle');
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  const dismiss = useCallback(() => {
    try {
      if (availableVersion) {
        sessionStorage.setItem(DISMISSED_OTA_KEY, availableVersion);
      }
    } catch {
      // ignore storage errors
    }
    setStatus('idle');
    setMessage(null);
  }, [availableVersion]);

  const applyUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  }, [waitingWorker]);

  // Web/PWA: Listen for a genuinely waiting Service Worker update
  useEffect(() => {
    if (isNativeAndroid() || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let cancelled = false;
    let regRef: ServiceWorkerRegistration | null = null;

    const markWaiting = (worker: ServiceWorker | null) => {
      if (cancelled || !worker) return;
      setWaitingWorker(worker);
      setAvailableVersion('sw-update');
      setStatus('applying');
      setMessage('A new version of Billio is ready.');
    };

    const onUpdateFound = () => {
      const installing = regRef?.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          markWaiting(installing);
        }
      });
    };

    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (cancelled || !reg) return;
        regRef = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          markWaiting(reg.waiting);
        }
        reg.addEventListener('updatefound', onUpdateFound);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      regRef?.removeEventListener('updatefound', onUpdateFound);
    };
  }, []);

  const checkForUpdate = useCallback(async (manual = false) => {
    const currentVer = getCurrentEffectiveVersion();

    // Web/PWA updates come automatically from Vercel + Service Worker
    if (!isNativeAndroid()) {
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        await reg?.update();
        if (reg?.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
          setStatus('applying');
          setMessage('A new version of Billio is ready.');
          return;
        }
      } catch {
        // non-fatal
      }
      setStatus('up_to_date');
      setMessage(manual ? 'You are on the latest web version.' : null);
      return;
    }

    if (!isSupabaseConfigured) {
      if (manual) {
        setStatus('up_to_date');
        setMessage('Using local build');
      }
      return;
    }

    setStatus('checking');
    setMessage(manual ? 'Checking for updates...' : null);

    try {
      const { data, error } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'web_bundle')
        .maybeSingle();

      if (error || !data?.value) {
        setStatus('up_to_date');
        setMessage(manual ? `You're on the latest version (v${currentVer})` : null);
        return;
      }

      const cfg = data.value as WebBundleConfig;
      const remoteVersion = (cfg.version || '').trim();
      const bundleUrl = (cfg.url || '').trim();

      const hasNewer =
        Boolean(remoteVersion) && compareVersions(currentVer, remoteVersion) < 0;

      if (!hasNewer || !bundleUrl || !bundleUrl.startsWith('https://')) {
        setStatus('up_to_date');
        setMessage(manual ? `You're up to date (v${currentVer})` : null);
        return;
      }

      if (!manual) {
        try {
          if (sessionStorage.getItem(DISMISSED_OTA_KEY) === remoteVersion) {
            setStatus('idle');
            return;
          }
        } catch {
          // ignore
        }
      }

      setAvailableVersion(remoteVersion);
      setStatus('downloading');
      setMessage(`Pulling Billio v${remoteVersion}...`);

      // Guard against stalled GitHub Release downloads spinning indefinitely
      const downloadPromise = CapacitorUpdater.download({
        url: bundleUrl,
        version: remoteVersion,
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Update download timed out.')), 25000)
      );

      const bundle = await Promise.race([downloadPromise, timeoutPromise]);

      try {
        localStorage.setItem(APPLIED_OTA_KEY, remoteVersion);
      } catch {
        // ignore storage errors
      }

      setStatus('applying');
      setMessage(`Applying v${remoteVersion} — restarting...`);

      await CapacitorUpdater.set(bundle);
    } catch (err) {
      setStatus('error');
      setMessage(
        manual
          ? err instanceof Error
            ? err.message
            : 'Could not fetch update bundle.'
          : null
      );
    }
  }, []);

  useEffect(() => {
    if (isNativeAndroid() && !readyNotified) {
      readyNotified = true;
      void CapacitorUpdater.notifyAppReady().catch(() => {});
    }
    if (autoCheck && isNativeAndroid()) {
      const timer = setTimeout(() => {
        void checkForUpdate(false);
      }, 2500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [autoCheck, checkForUpdate]);

  return { status, availableVersion, message, checkForUpdate, dismiss, applyUpdate };
}
