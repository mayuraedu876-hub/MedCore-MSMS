import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdministrationPage } from './pages/AdministrationPage';
import { DashboardPage } from './pages/DashboardPage';
import { GoodsReceiptPage } from './pages/GoodsReceiptPage';
import { InventoryPage } from './pages/InventoryPage';
import { PosPage } from './pages/PosPage';
import { PrescriptionReviewPage } from './pages/PrescriptionReviewPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { PurchasingPage } from './pages/PurchasingPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReturnsPage } from './pages/ReturnsPage';
import { SignInPage } from './pages/SignInPage';
import { Permission, StaffRole } from './shared/types';

function defaultHomeForRole(role: StaffRole): string {
  if (role === 'CASHIER') return '/pos';
  if (role === 'PHARMACIST') return '/prescriptions';
  if (role === 'INVENTORY') return '/inventory';
  if (role === 'ACCOUNTANT') return '/reports';
  if (role === 'AUDITOR') return '/administration';
  return '/dashboard';
}

function ProtectedRoute({
  anyOf,
  children,
}: {
  anyOf?: Permission[];
  children: React.ReactNode;
}) {
  const { session, hasPermission } = useAuth();
  if (!session) {
    return <Navigate to="/sign-in" replace />;
  }
  if (anyOf && anyOf.length > 0 && !anyOf.some((perm) => hasPermission(perm))) {
    const home = defaultHomeForRole(session.user.role);
    return (
      <AppShell
        title="Access Restricted"
        subtitle="Role-based permissions prevent opening this module"
      >
        <div className="max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2 text-light-error dark:text-dark-error">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">lock</span>
            <h2 className="font-title text-title-md">Permission Denied</h2>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Signed in as <strong className="text-light-on-surface dark:text-dark-on-surface">{session.user.name}</strong> ({session.user.roleLabel}). Your assigned role does not grant access to this operational module.
          </p>
          <Link
            to={home}
            className="self-start px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
          >
            Return to Allowed Workspace
          </Link>
        </div>
      </AppShell>
    );
  }
  return <>{children}</>;
}

function RootRedirect() {
  const { session } = useAuth();
  if (!session) return <Navigate to="/sign-in" replace />;
  return <Navigate to={defaultHomeForRole(session.user.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute anyOf={['dashboard:view']}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pos"
            element={
              <ProtectedRoute anyOf={['pos:operate']}>
                <PosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/returns"
            element={
              <ProtectedRoute anyOf={['returns:process']}>
                <ReturnsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory"
            element={
              <ProtectedRoute anyOf={['inventory:view']}>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory/:id"
            element={
              <ProtectedRoute anyOf={['inventory:view']}>
                <ProductDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/purchasing"
            element={
              <ProtectedRoute anyOf={['purchasing:view']}>
                <PurchasingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/goods-receipt/:poId"
            element={
              <ProtectedRoute anyOf={['grn:receive', 'purchasing:view']}>
                <GoodsReceiptPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/prescriptions"
            element={
              <ProtectedRoute anyOf={['rx:review']}>
                <PrescriptionReviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute anyOf={['reports:view']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/administration"
            element={
              <ProtectedRoute anyOf={['admin:staff', 'admin:settings', 'admin:audit']}>
                <AdministrationPage />
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
