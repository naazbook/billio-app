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

let readyNotified = false;

/**
 * Self-hosted OTA updater for Capacitor 6 Android APK.
 * Checks app_config.web_bundle ({ version, url }), downloads the signed HTTPS dist.zip,
 * shows live progress, and applies seamlessly with built-in rollback protection.
 */
export function useOtaUpdate(autoCheck = true) {
  const [status, setStatus] = useState<OtaStatus>('idle');
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const checkForUpdate = useCallback(async (manual = false) => {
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
        setMessage(manual ? `You're on the latest version (v${APP_VERSION})` : null);
        return;
      }

      const cfg = data.value as WebBundleConfig;
      const remoteVersion = (cfg.version || '').trim();
      const bundleUrl = (cfg.url || '').trim();

      const hasNewer =
        Boolean(remoteVersion) && compareVersions(APP_VERSION, remoteVersion) < 0;

      // On Web/PWA, Service Worker auto-updates on reload
      if (!isNativeAndroid()) {
        if (hasNewer) {
          setAvailableVersion(remoteVersion);
          setStatus('applying');
          setMessage(`New version v${remoteVersion} available — refresh to apply`);
        } else {
          setStatus('up_to_date');
          setMessage(manual ? `You're up to date (v${APP_VERSION})` : null);
        }
        return;
      }

      if (!hasNewer || !bundleUrl || !bundleUrl.startsWith('https://')) {
        setStatus('up_to_date');
        setMessage(manual ? `You're up to date (v${APP_VERSION})` : null);
        return;
      }

      setAvailableVersion(remoteVersion);
      setStatus('downloading');
      setMessage(`Pulling Billio v${remoteVersion}...`);

      const bundle = await CapacitorUpdater.download({
        url: bundleUrl,
        version: remoteVersion,
      });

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
