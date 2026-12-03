import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { Spinner } from './components/ui';
import { useAuth } from './context/AuthContext';
import { DashboardPage } from './pages/Dashboard';
import { DataListPage } from './pages/DataList';
import { DataTpaPage } from './pages/DataTpa';
import { EntryDetailPage } from './pages/EntryDetail';
import { EntryFormPage } from './pages/EntryForm';
import { LoginPage } from './pages/Login';
import { NotFoundPage } from './pages/NotFound';
import { ProfilePage } from './pages/Profile';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [pathname]);
  return null;
}

function Protected({ children }: { children: ReactNode }) {
  const { loading, boot } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner full label="Memuat sesi…" />;
  if (!boot) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function App() {
  const { boot } = useAuth();
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/login" element={boot ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route element={<Protected><AppShell /></Protected>}>
          <Route index element={<DashboardPage />} />
          <Route path="input/masuk" element={<EntryFormPage kind="masuk" />} />
          <Route path="input/pemilahan" element={<EntryFormPage kind="pemilahan" />} />
          <Route path="input/keluar" element={<EntryFormPage kind="keluar" />} />
          <Route path="data" element={<DataListPage />} />
          <Route path="data/:id" element={<EntryDetailPage />} />
          <Route path="tpa" element={<DataTpaPage />} />
          <Route path="profil" element={<ProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
