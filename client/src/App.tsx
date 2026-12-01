import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { FamilyPage } from './pages/FamilyPage';
import { KitDetailPage } from './pages/KitDetailPage';
import { KitsPage } from './pages/KitsPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { SearchPage } from './pages/SearchPage';
import { ShoppingPage } from './pages/ShoppingPage';
import { savePendingInviteCode } from './utils/invite';

function InviteLanding() {
  const { code } = useParams<{ code: string }>();
  useEffect(() => {
    if (code) {
      savePendingInviteCode(code);
    }
  }, [code]);
  return <Navigate to="/" replace />;
}

export function AppRoutes() {
  const { loading, user } = useAuth();

  if (loading) {
    return (
      <div className="app-shell app-shell--auth" style={{ textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)' }}>Загружаем «Рядом»...</p>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/invite/:code" element={<InviteLanding />} />
      <Route
        path="*"
        element={
          !user ? (
            <LoginPage />
          ) : !user.onboardingCompleted ? (
            <OnboardingPage />
          ) : (
            <Layout>
              <Routes>
                <Route path="/" element={<KitsPage />} />
                <Route path="/kits/:kitId" element={<KitDetailPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/shopping" element={<ShoppingPage />} />
                <Route path="/family" element={<FamilyPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          )
        }
      />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
