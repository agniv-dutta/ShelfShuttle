import { useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { IconBuildingWarehouse, IconChartBar, IconMenu2, IconLogout, IconUserCog, IconTruck, IconX } from '@tabler/icons-react';
import { useAuth } from '../auth/useAuth';
import { API_BASE_URL } from '../api/client';

export function AppShell() {
  const { user, logout, hasRole } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: async () => {
      const response = await fetch(`${API_BASE_URL}/health/`);
      return response.ok;
    },
    refetchInterval: () => (document.visibilityState === 'visible' ? 10000 : false),
    refetchOnWindowFocus: true,
    retry: 1,
  });
  const online = healthQuery.data === true;
  const checking = healthQuery.isFetching && healthQuery.data === undefined;
  const links = [
    { to: '/', label: 'Warehouse', icon: IconBuildingWarehouse, visible: true },
    { to: '/shuttle', label: 'Shuttle', icon: IconTruck, visible: true },
    { to: '/dashboard', label: 'Dashboard', icon: IconChartBar, visible: hasRole('admin', 'auditor') },
    { to: '/users', label: 'User management', icon: IconUserCog, visible: hasRole('admin') },
  ].filter((item) => item.visible);

  function signOut() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-button mobile-menu-button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <IconX size={21} /> : <IconMenu2 size={21} />}
        </button>
        <NavLink to="/" className="brand"><span className="brand-mark">S</span><span>Shelf<span className="brand-light">Shuttle</span></span></NavLink>
        <div className="topbar-user">
          <div className="user-avatar">{user?.username.slice(0, 1).toUpperCase()}</div>
          <div className="user-ident"><strong>{user?.username}</strong><span className={`role-badge role-${user?.role}`}>{user?.role}</span></div>
          <button className="logout-button" onClick={signOut}><IconLogout size={17} /><span>Sign out</span></button>
        </div>
      </header>
      <div className="shell-body">
        <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
          <p className="nav-caption">WORKSPACE</p>
          <nav aria-label="Main navigation">
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`} onClick={() => setMenuOpen(false)}>
                <Icon size={19} stroke={1.8} /><span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-bottom"><span className={`live-dot ${online ? '' : checking ? 'live-dot-warn' : 'live-dot-offline'}`} /> {online ? 'Warehouse system online' : checking ? 'Reconnecting…' : 'System offline'}</div>
        </aside>
        {menuOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-header"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</div>;
}

export function Feedback({ message, kind = 'success' }: { message: string; kind?: 'success' | 'error' }) {
  if (!message) return null;
  return <div role="status" aria-live="polite" className={`feedback feedback-${kind}`} data-testid={kind === 'success' ? 'toast-success' : 'toast-error'}>{message}</div>;
}

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return <div className="loading-state"><span className="spinner" />{label}</div>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="error-state"><strong>We couldn’t load this information.</strong><p>{message}</p>{retry && <button className="button button-secondary" onClick={retry}>Try again</button>}</div>;
}
