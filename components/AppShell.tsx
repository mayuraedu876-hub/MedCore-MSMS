import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Permission } from '../shared/types';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  permission?: Permission;
  matchPrefixes: string[];
  badge?: number;
}

export function AppShell({
  title,
  subtitle,
  headerActions,
  children,
}: {
  title: string;
  subtitle: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { session, pendingRxCount, darkMode, toggleDarkMode, switchStore, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!session) return null;

  const navItems: NavItem[] = [
    { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', permission: 'dashboard:view', matchPrefixes: ['/dashboard'] },
    { to: '/pos', label: 'Point of Sale', icon: 'point_of_sale', permission: 'pos:operate', matchPrefixes: ['/pos', '/returns'] },
    { to: '/inventory', label: 'Inventory', icon: 'inventory_2', permission: 'inventory:view', matchPrefixes: ['/inventory'] },
    { to: '/purchasing', label: 'Purchasing', icon: 'local_shipping', permission: 'purchasing:view', matchPrefixes: ['/purchasing', '/goods-receipt'] },
    {
      to: '/prescriptions',
      label: 'Prescriptions',
      icon: 'prescriptions',
      permission: 'rx:review',
      matchPrefixes: ['/prescriptions'],
      badge: pendingRxCount,
    },
    { to: '/reports', label: 'Reports', icon: 'bar_chart', permission: 'reports:view', matchPrefixes: ['/reports'] },
    { to: '/administration', label: 'Administration', icon: 'admin_panel_settings', matchPrefixes: ['/administration'] },
  ];

  const visibleNavItems = navItems.filter((item) => {
    if (item.to === '/administration') {
      return hasPermission('admin:staff') || hasPermission('admin:audit') || hasPermission('admin:settings');
    }
    if (!item.permission) return true;
    return hasPermission(item.permission);
  });

  const handleSignOut = async () => {
    await logout();
    navigate('/sign-in');
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Persistent Left Navigation Rail */}
      <aside className="w-full lg:w-56 shrink-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-b lg:border-b-0 lg:border-r border-light-outline-variant dark:border-dark-outline-variant lg:min-h-screen flex flex-col justify-between">
        <div className="p-4 flex flex-col gap-5">
          {/* Brand Mark */}
          <div className="flex items-center justify-between gap-2 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">local_pharmacy</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">MedCore MSMS</span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">{session.store.name}</span>
              </div>
            </div>
          </div>

          {/* Branch Switcher (Multi-Store SaaS Context) */}
          {session.availableStores.length > 1 && (
            <div className="px-1">
              <label htmlFor="branch-select" className="sr-only">Active store branch</label>
              <select
                id="branch-select"
                value={session.store.id}
                onChange={(e) => switchStore(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              >
                {session.availableStores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.code} · {st.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Primary Navigation */}
          <nav aria-label="Primary navigation" className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
            {visibleNavItems.map((item) => {
              const active = item.matchPrefixes.some((p) => location.pathname.startsWith(p));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={
                    active
                      ? 'flex items-center justify-between gap-2 px-3 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shrink-0 transition-colors'
                      : 'flex items-center justify-between gap-2 px-3 py-2 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors shrink-0'
                  }
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <span
                      className="material-symbols-outlined text-[18px]"
                      style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="font-label text-label-lg whitespace-nowrap">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      role="status"
                      className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container tabular-nums"
                    >
                      <span className="font-label text-label-sm">{item.badge}</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Staff Identity Footer */}
        <div className="hidden lg:flex flex-col gap-2 p-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface flex items-center justify-center border border-light-outline-variant dark:border-dark-outline-variant shrink-0">
                <span className="font-label text-label-sm">{session.user.initials}</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {session.user.name}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {session.user.roleLabel}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                title={darkMode ? 'Light mode' : 'Dark mode'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {darkMode ? 'light_mode' : 'dark_mode'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center justify-center w-8 h-8 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-b border-light-outline-variant dark:border-dark-outline-variant px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{title}</h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{subtitle}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="p-6 flex-1">{children}</main>
      </div>
    </div>
  );
}
