import { useCallback, useEffect, useState } from 'react';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { isNativeAndroid, urlBase64ToUint8Array } from '@/lib/platform';

export type PushRegistrationState = 'idle' | 'registering' | 'enabled' | 'denied' | 'unsupported' | 'error';

export function usePushNotifications(userId: string | undefined, onNavigate?: (url: string) => void) {
  const [state, setState] = useState<PushRegistrationState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Restore saved registration state on mount so UI reflects active alerts immediately
  useEffect(() => {
    if (!userId || !isSupabaseConfigured) return;
    const platform = isNativeAndroid() ? 'android' : 'ios_pwa';
    let cancelled = false;

    void supabase
      .from('user_devices')
      .select('id')
      .eq('user_id', userId)
      .eq('platform', platform)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data?.id) {
          setState('enabled');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const registerPush = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) {
      setState('error');
      setErrorMessage('Sign in first to enable push notifications.');
      return false;
    }

    setState('registering');
    setErrorMessage(null);

    try {
      // Android Native FCM via Capacitor
      if (isNativeAndroid()) {
        const permStatus = await PushNotifications.requestPermissions();
        if (permStatus.receive !== 'granted') {
          setState('denied');
          return false;
        }

        // Create v2 notification channels with custom Billio tones (Android locks sound per channel ID)
        try {
          await PushNotifications.createChannel({
            id: 'billio_receipts_v2',
            name: 'Receipts & Dispatches',
            description: 'Instant receipt dispatches and approval alerts',
            importance: 5,
            visibility: 1,
            sound: 'billio_receipt',
            vibration: true,
          });
          await PushNotifications.createChannel({
            id: 'billio_admin_v2',
            name: 'Buyer Requests',
            description: 'New bookstore signup and approval requests',
            importance: 4,
            visibility: 1,
            sound: 'billio_admin',
            vibration: true,
          });
        } catch {
          // Channel creation may fail on older Android versions; non-fatal
        }

        const token = await new Promise<string>((resolve, reject) => {
          const timeout = setTimeout(() => {
            void cleanup();
            reject(new Error('FCM registration timed out'));
          }, 15000);

          let regHandle: { remove: () => Promise<void> } | null = null;
          let errHandle: { remove: () => Promise<void> } | null = null;

          const cleanup = async () => {
            if (regHandle) await regHandle.remove().catch(() => {});
            if (errHandle) await errHandle.remove().catch(() => {});
          };

          void PushNotifications.addListener('registration', (t) => {
            clearTimeout(timeout);
            void cleanup();
            resolve(t.value);
          }).then((h) => {
            regHandle = h;
          });

          void PushNotifications.addListener('registrationError', (err) => {
            clearTimeout(timeout);
            void cleanup();
            reject(new Error(err.error || 'FCM registration error'));
          }).then((h) => {
            errHandle = h;
          });

          void PushNotifications.register();
        });

        const { error } = await supabase.from('user_devices').upsert(
          {
            user_id: userId,
            platform: 'android',
            push_token: token,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,platform' }
        );
        if (error) throw error;

        setState('enabled');
        return true;
      }

      // iOS Safari PWA / Web Push (VAPID)
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        setState('unsupported');
        setErrorMessage('Add Billio to your Home Screen in Safari to enable push notifications.');
        return false;
      }

      const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
      if (!vapidPublicKey) {
        setState('error');
        setErrorMessage('VITE_VAPID_PUBLIC_KEY is not configured in Vercel environment variables.');
        return false;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState('denied');
        setErrorMessage('Notification permission denied in browser settings.');
        return false;
      }

      const registration = await navigator.serviceWorker.ready;
      const appServerKey = urlBase64ToUint8Array(vapidPublicKey) as BufferSource;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
      }

      const { error } = await supabase.from('user_devices').upsert(
        {
          user_id: userId,
          platform: 'ios_pwa',
          push_token: subscription.toJSON(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,platform' }
      );
      if (error) throw error;

      setState('enabled');
      return true;
    } catch (err) {
      setState('error');
      const raw = err instanceof Error ? err.message : 'Could not enable notifications';
      if (/push service error/i.test(raw)) {
        setErrorMessage(
          'Push service rejected registration. Check: (1) use Chrome/Edge or iOS Home Screen PWA (not Brave with Google push off), (2) verify VITE_VAPID_PUBLIC_KEY in Vercel has no quotes/spaces.'
        );
      } else {
        setErrorMessage(raw);
      }
      return false;
    }
  }, [userId, onNavigate]);

  return { state, errorMessage, registerPush };
}
