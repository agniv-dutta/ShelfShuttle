import { lazy, Suspense, useEffect } from 'react';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { setUnauthorizedHandler } from './api/client';
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/useAuth';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';

const WarehousePage = lazy(() => import('./pages/WarehousePage').then((module) => ({ default: module.WarehousePage })));
const ShuttlePage = lazy(() => import('./pages/ShuttlePage').then((module) => ({ default: module.ShuttlePage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((module) => ({ default: module.UsersPage })));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 1000 } } });

function ForbiddenPage() {
  const { user } = useAuth();
  return <div className="forbidden-page"><div className="forbidden-code">403</div><h1>Access restricted</h1><p>Your {user?.role} account doesn’t have permission to view this page.</p><a className="button button-primary" href="/">Back to warehouse</a></div>;
}

function AuthExpiryHandler() {
  const { logout } = useAuth();
  useEffect(() => {
    setUnauthorizedHandler(() => {
      sessionStorage.setItem('shelfshuttle.sessionExpired', 'Your session expired. Please sign in again.');
      logout();
    });
    return () => setUnauthorizedHandler(() => undefined);
  }, [logout]);
  return null;
}

function PageLoading() {
  return <div className="loading-state"><span className="spinner" />Loading workspace…</div>;
}

export default function App() {
  return <MantineProvider><QueryClientProvider client={queryClient}><AuthProvider><AuthExpiryHandler /><BrowserRouter><Suspense fallback={<PageLoading />}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forbidden" element={<ProtectedRoute><ForbiddenPage /></ProtectedRoute>} />
      <Route path="/" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
        <Route index element={<WarehousePage />} />
        <Route path="shuttle" element={<ShuttlePage />} />
        <Route path="dashboard" element={<ProtectedRoute roles={['admin', 'auditor']}><DashboardPage /></ProtectedRoute>} />
        <Route path="users" element={<ProtectedRoute roles={['admin']}><UsersPage /></ProtectedRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense></BrowserRouter></AuthProvider></QueryClientProvider></MantineProvider>;
}
