import { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { compareVersions, isNativeAndroid } from '@/lib/platform';
import { APP_VERSION, type AndroidVersionConfig } from '@/types/billio';

export function useApkUpdateCheck() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [config, setConfig] = useState<AndroidVersionConfig | null>(null);

  useEffect(() => {
    if (!isNativeAndroid() || !isSupabaseConfigured) return;

    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'android_version')
        .maybeSingle();

      if (cancelled || !data?.value) return;
      const cfg = data.value as AndroidVersionConfig;
      setConfig(cfg);

      if (cfg.min_version && compareVersions(APP_VERSION, cfg.min_version) < 0) {
        setUpdateAvailable(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return { updateAvailable, config };
}
