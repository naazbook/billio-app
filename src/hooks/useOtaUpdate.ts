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
 * Zero-touch self-hosted OTA updater for Capacitor 6 Android APK.
 * Checks app_config.web_bundle ({ version, url }), downloads the HTTPS dist.zip,
 * shows live progress, and applies seamlessly with built-in rollback protection.
 */
export function useOtaUpdate(autoCheck = true) {
  const [status, setStatus] = useState<OtaStatus>('idle');
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const checkForUpdate = useCallback(async (manual = false) => {
    const currentVer = getCurrentEffectiveVersion();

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

      // On Web/PWA, Service Worker auto-updates on reload
      if (!isNativeAndroid()) {
        if (hasNewer) {
          setAvailableVersion(remoteVersion);
          setStatus('applying');
          setMessage(`New version v${remoteVersion} available — refresh to apply`);
        } else {
          setStatus('up_to_date');
          setMessage(manual ? `You're up to date (v${currentVer})` : null);
        }
        return;
      }

      if (!hasNewer || !bundleUrl || !bundleUrl.startsWith('https://')) {
        setStatus('up_to_date');
        setMessage(manual ? `You're up to date (v${currentVer})` : null);
        return;
      }

      setAvailableVersion(remoteVersion);
      setStatus('downloading');
      setMessage(`Pulling Billio v${remoteVersion}...`);

      const bundle = await CapacitorUpdater.download({
        url: bundleUrl,
        version: remoteVersion,
      });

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
            : 'Could not check for updates.'
          : null
      );
    }
  }, []);

  useEffect(() => {
    // Always confirm current bundle booted cleanly so CapacitorUpdater won't roll back
    if (isNativeAndroid() && !readyNotified) {
      readyNotified = true;
      void CapacitorUpdater.notifyAppReady().catch(() => {});
    }
    if (autoCheck) {
      const timer = setTimeout(() => {
        void checkForUpdate(false);
      }, 2500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [autoCheck, checkForUpdate]);

  return { status, availableVersion, message, checkForUpdate };
}
