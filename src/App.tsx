import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AuthPage } from '@/pages/AuthPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { WaitingRoomPage } from '@/pages/WaitingRoomPage';
import { JoinPage } from '@/pages/JoinPage';
import { AdminHomePage } from '@/pages/AdminHomePage';
import { AdminScanPage } from '@/pages/AdminScanPage';
import { AdminBuyersPage } from '@/pages/AdminBuyersPage';
import { BuyerHomePage } from '@/pages/BuyerHomePage';
import { ReceiptFocusPage } from '@/pages/ReceiptFocusPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SplashScreen } from '@/components/SplashScreen';
import { PrototypePreviewPage } from '@/pages/PrototypePreviewPage';

function LoadingScreen() {
  return (
    <div className="obsidian-canvas flex min-h-screen items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-white/70" strokeWidth={1.5} />
    </div>
  );
}

function RootGate() {
  const { user, profile, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <AuthPage />;
  if (!profile) return <LoadingScreen />;

  if (profile.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  // Buyer flow: onboarding -> waiting room -> buyer feed
  if (!profile.shop_name || !profile.zone) {
    return <OnboardingPage />;
  }
  if (profile.status !== 'approved') {
    return <WaitingRoomPage />;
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
  const { user, profile, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/" replace />;
  if (!profile) return <LoadingScreen />;

  if (requireAdmin && profile.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  if (!requireAdmin && profile.role === 'buyer' && profile.status !== 'approved') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <SplashScreen />
      <BrowserRouter>
        <Routes>
          <Route path="/join" element={<JoinPage />} />
          <Route path="/preview" element={<PrototypePreviewPage />} />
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
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
