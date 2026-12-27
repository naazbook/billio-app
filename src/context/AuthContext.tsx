import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { isNativeAndroid } from '@/lib/platform';
import { clearOfflineCache } from '@/lib/offlineCache';
import { clearWidgetSnapshot } from '@/lib/widgetBridge';
import { updateAppBadge, type Profile } from '@/types/billio';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileError: string | null;
  loading: boolean;
  configured: boolean;
  refreshProfile: () => Promise<{ profile: Profile | null; error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithEmail: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updateOnboarding: (data: { shop_name: string; zone: string; phone?: string }) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string): Promise<{ profile: Profile | null; error: string | null }> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      setProfileError(error.message);
      setProfile(null);
      return { profile: null, error: error.message };
    }
    if (data) {
      setProfileError(null);
      const p = data as Profile;
      setProfile(p);
      return { profile: p, error: null };
    }
    const msg = 'No profile row found for this user. Ensure handle_new_user trigger is installed in Supabase.';
    setProfileError(msg);
    setProfile(null);
    return { profile: null, error: msg };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id || !isSupabaseConfigured) {
      return { profile: null, error: 'Not signed in.' };
    }
    return await fetchProfile(session.user.id);
  }, [session?.user?.id, fetchProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user?.id) {
        await fetchProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user?.id) {
        await fetchProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured. Add .env.local keys.' };

    // Native Android APK: open built-in Google "Choose an account" bottom sheet
    if (isNativeAndroid()) {
      const webClientId = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined)?.trim();
      if (!webClientId) {
        return {
          error: 'Native Google Sign-In requires VITE_GOOGLE_WEB_CLIENT_ID to be set before building the APK.',
        };
      }

      try {
        await SocialLogin.initialize({
          google: {
            webClientId,
            mode: 'online',
          },
        });

        const res = await SocialLogin.login({
          provider: 'google',
          options: {
            style: 'standard',
          },
        });

        const result = res.result as { idToken?: string | null };
        if (!result?.idToken) {
          return { error: 'Google sign-in did not return an ID token.' };
        }

        const { error } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: result.idToken,
        });
        return { error: error?.message ?? null };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Google sign-in cancelled or failed.' };
      }
    }

    // Web / iOS PWA: standard OAuth redirect
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    return { error: error?.message ?? null };
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured. Add .env.local keys.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, fullName: string) => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured. Add .env.local keys.' };
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    return { error: error?.message ?? null };
  }, []);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    // Remove this device's push token BEFORE signOut so RLS auth.uid() still authorizes deletion
    const uid = session?.user?.id;
    if (uid) {
      const platform = isNativeAndroid() ? 'android' : 'ios_pwa';
      try {
        await supabase.from('user_devices').delete().eq('user_id', uid).eq('platform', platform);
      } catch {
        // Non-fatal
      }
    }
    await clearOfflineCache();
    clearWidgetSnapshot();
    updateAppBadge(0);
    // Use local scope so instant navigation doesn't trigger net::ERR_ABORTED on global revoke
    await supabase.auth.signOut({ scope: 'local' });
    setProfile(null);
    setSession(null);
  }, [session?.user?.id]);

  const updateOnboarding = useCallback(
    async (data: { shop_name: string; zone: string; phone?: string }) => {
      if (!session?.user?.id || !isSupabaseConfigured) {
        return { error: 'Not authenticated.' };
      }
      const { error } = await supabase
        .from('profiles')
        .update({
          shop_name: data.shop_name.trim(),
          zone: data.zone.trim(),
          phone: data.phone?.trim() || null,
        })
        .eq('id', session.user.id);

      if (!error) {
        await fetchProfile(session.user.id);
      }
      return { error: error?.message ?? null };
    },
    [session?.user?.id, fetchProfile]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        profileError,
        loading,
        configured: isSupabaseConfigured,
        refreshProfile,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signOut,
        updateOnboarding,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
