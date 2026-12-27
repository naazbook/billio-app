import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { Loader2 } from 'lucide-react';
import { isNativeAndroid, isNativePlatform } from '@/lib/platform';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AuthPage } from '@/pages/AuthPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { WaitingRoomPage } from '@/pages/WaitingRoomPage';
import { JoinPage } from '@/pages/JoinPage';
import { AdminHomePage } from '@/pages/AdminHomePage';
import { AdminBuyersPage } from '@/pages/AdminBuyersPage';
import { BuyerHomePage } from '@/pages/BuyerHomePage';
import { ReceiptFocusPage } from '@/pages/ReceiptFocusPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { PrivacyPolicyPage } from '@/pages/PrivacyPolicyPage';
import { TermsPage } from '@/pages/TermsPage';
import { AboutPage } from '@/pages/AboutPage';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OtaUpdateBanner } from '@/components/OtaUpdateBanner';
import { SplashScreen } from '@/components/SplashScreen';

const AdminScanPage = lazy(() =>
  import('@/pages/AdminScanPage').then((m) => ({ default: m.AdminScanPage }))
);
const ScanRelayPage = lazy(() =>
  import('@/pages/ScanRelayPage').then((m) => ({ default: m.ScanRelayPage }))
);
const PrototypePreviewPage = lazy(() =>
  import('@/pages/PrototypePreviewPage').then((m) => ({ default: m.PrototypePreviewPage }))
);

const POST_AUTH_KEY = 'billio_post_auth_path';

function savePostAuthPath(pathname: string, search: string): void {
  const full = `${pathname}${search}`;
  // Only store safe same-origin relative paths (never open redirects or root/auth)
  if (full.startsWith('/') && !full.startsWith('//') && full !== '/' && !full.startsWith('/join')) {
    try {
      sessionStorage.setItem(POST_AUTH_KEY, full);
    } catch {
      // ignore storage errors
    }
  }
}

function consumePostAuthPath(): string | null {
  try {
    const val = sessionStorage.getItem(POST_AUTH_KEY);
    if (val) sessionStorage.removeItem(POST_AUTH_KEY);
    if (val && val.startsWith('/') && !val.startsWith('//')) return val;
  } catch {
    // ignore
  }
  return null;
}

function LoadingScreen() {
  return (
    <div className="obsidian-canvas flex min-h-screen items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-white/70" strokeWidth={1.5} />
    </div>
  );
}

function ProfileErrorScreen({ message }: { message: string }) {
  const { refreshProfile, signOut } = useAuth();
  return (
    <div className="obsidian-canvas flex min-h-screen flex-col items-center justify-center px-6 text-center text-white">
      <h1 className="text-lg font-semibold">Profile Load Error</h1>
      <p className="mt-2 max-w-xs text-xs text-zinc-300">{message}</p>
      <div className="mt-5 flex gap-2.5">
        <button
          type="button"
          onClick={() => refreshProfile()}
          className="rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#09090B]"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={() => signOut()}
          className="frosted-btn rounded-full px-5 py-2.5 text-xs font-medium text-white"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}

function RootGate() {
  const { user, profile, profileError, loading } = useAuth();
  const navigate = useNavigate();
  const [editingShop, setEditingShop] = useState(false);

  const canResume = Boolean(
    user &&
      profile &&
      !profileError &&
      (profile.role === 'admin' || (profile.shop_name && profile.zone && profile.status === 'approved'))
  );

  useEffect(() => {
    if (!canResume) return;
    const saved = consumePostAuthPath();
    if (saved) {
      navigate(saved, { replace: true });
    }
  }, [canResume, navigate]);

  if (loading) return <LoadingScreen />;
  if (!user) return <AuthPage />;
  if (profileError) return <ProfileErrorScreen message={profileError} />;
  if (!profile) return <LoadingScreen />;

  if (profile.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  // Buyer flow: onboarding -> waiting room -> buyer feed
  if (editingShop || !profile.shop_name || !profile.zone) {
    return <OnboardingPage />;
  }
  if (profile.status !== 'approved') {
    return <WaitingRoomPage onEditProfile={() => setEditingShop(true)} />;
  }
  return <Navigate to="/buyer" replace />;
}

function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, profile, profileError, loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      savePostAuthPath(location.pathname, location.search);
    }
  }, [loading, user, location.pathname, location.search]);

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/" replace />;
  if (profileError) return <ProfileErrorScreen message={profileError} />;
  if (!profile) return <LoadingScreen />;

  if (requireAdmin && (profile.role !== 'admin' || profile.status !== 'approved')) {
    return <Navigate to="/" replace />;
  }
  if (!requireAdmin && profile.role === 'buyer' && profile.status !== 'approved') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function DeepLinkListener() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isNativePlatform()) return;
    let removeListener: (() => void) | undefined;

    void CapApp.addListener('appUrlOpen', ({ url }) => {
      try {
        if (!url.startsWith('billio://')) return;
        const parsed = new URL(url);
        const path = `/${parsed.host}${parsed.pathname}${parsed.search}`.replace(/\/+/g, '/');
        if (path.startsWith('/') && path.length > 1) {
          navigate(path);
        }
      } catch {
        // ignore malformed deep links
      }
    }).then((handle) => {
      removeListener = () => {
        void handle.remove();
      };
    });

    return () => {
      if (removeListener) removeListener();
    };
  }, [navigate]);

  // Global cold-start & background notification tap routing on Android
  useEffect(() => {
    if (!isNativeAndroid()) return;
    let removePushListener: (() => void) | undefined;

    void PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = action.notification.data as { url?: string; deep_link?: string } | undefined;
      const target = data?.url;
      if (target && target.startsWith('/') && !target.startsWith('//')) {
        navigate(target);
      }
    }).then((handle) => {
      removePushListener = () => {
        void handle.remove();
      };
    });

    return () => {
      if (removePushListener) removePushListener();
    };
  }, [navigate]);

  // Native Android ACTION_SEND share-in listener (cold start + warm start)
  useEffect(() => {
    const win = window as Window & { __BILLIO_SHARED_IMAGE__?: string };

    const handleNativeShare = () => {
      if (win.__BILLIO_SHARED_IMAGE__) {
        navigate('/admin/scan?native_share=1');
      }
    };

    if (win.__BILLIO_SHARED_IMAGE__) {
      handleNativeShare();
    }
    window.addEventListener('billio-native-share', handleNativeShare);
    return () => window.removeEventListener('billio-native-share', handleNativeShare);
  }, [navigate]);

  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SplashScreen />
        <OtaUpdateBanner />
        <BrowserRouter>
          <DeepLinkListener />
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route path="/join" element={<JoinPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route
                path="/preview"
                element={
                  import.meta.env.DEV ? (
                    <PrototypePreviewPage />
                  ) : (
                    <ProtectedRoute requireAdmin>
                      <PrototypePreviewPage />
                    </ProtectedRoute>
                  )
                }
              />
              <Route path="/" element={<RootGate />} />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminHomePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/scan"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminScanPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/buyers"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminBuyersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/scan-relay/:sessionId"
                element={
                  <ProtectedRoute requireAdmin>
                    <ScanRelayPage />
                  </ProtectedRoute>
                }
              />

              {/* Buyer Routes */}
              <Route
                path="/buyer"
                element={
                  <ProtectedRoute>
                    <BuyerHomePage />
                  </ProtectedRoute>
                }
              />

              {/* Shared Protected Routes */}
              <Route
                path="/receipt/:id"
                element={
                  <ProtectedRoute>
                    <ReceiptFocusPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
