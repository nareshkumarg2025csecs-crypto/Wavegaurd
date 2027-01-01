import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { WaveGuardProvider } from './contexts/WaveGuardContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AlertsPage } from './pages/AlertsPage';
import { HistoryPage } from './pages/HistoryPage';
import { NotesPage } from './pages/NotesPage';
import { SettingsPage } from './pages/SettingsPage';
import { AboutPage } from './pages/AboutPage';
import { LocationPage } from './pages/LocationPage';
import { OceanDataPage } from './pages/OceanDataPage';
import { MobileDownloadPage } from './pages/MobileDownloadPage';
import { MobileGuardAndAlarm } from './components/MobileGuardAndAlarm';

const OceanXArViewer = React.lazy(() => import('./features/ocean-x-ar/components/ARViewer'));

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center text-sm text-muted">
        Initializing WaveGuard...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export function App() {
  return (
    <AuthProvider>
      <WaveGuardProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <MobileGuardAndAlarm />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/mobile-download" element={<MobileDownloadPage />} />
            <Route
              path="/ocean-x-ar"
              element={
                <Suspense
                  fallback={
                    <div className="min-h-screen bg-[#031120] flex items-center justify-center text-sm text-cyan-300 font-mono">
                      Loading WAVEGUARD OCEAN-X AR...
                    </div>
                  }
                >
                  <OceanXArViewer />
                </Suspense>
              }
            />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<DashboardPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/alerts" element={<AlertsPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/location" element={<LocationPage />} />
              <Route path="/ocean" element={<OceanDataPage />} />
              <Route path="/notes" element={<NotesPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/about" element={<AboutPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </WaveGuardProvider>
    </AuthProvider>
  );
}

export default App;
