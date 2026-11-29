import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Package } from 'lucide-react';
import { LoadingState } from '../components/common';
import { AppShell } from '../components/layout';
import { useTranslation } from '../i18n/useTranslation';
import {
  RedirectIfRegistered,
  RequireAppAccess,
  RequireRegisteredRoute,
} from '../components/auth';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { VerifyOtpPage } from '../pages/VerifyOtpPage';
import { KhataPage } from '../pages/KhataPage';
import { CustomersPage } from '../pages/CustomersPage';
import { SuppliersPage } from '../pages/SuppliersPage';
import { PartyDetailPage } from '../pages/PartyDetailPage';
import { ProfilePage } from '../pages/ProfilePage';
import { SettingsPage } from '../pages/SettingsPage';
import { ModulePlaceholderPage } from '../pages/ModulePlaceholderPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ROUTES } from '../utils/constants';

const AssistantPage = lazy(() =>
  import('../pages/AssistantPage').then((m) => ({ default: m.AssistantPage }))
);
const DashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const TransactionsPage = lazy(() =>
  import('../pages/TransactionsPage').then((m) => ({
    default: m.TransactionsPage,
  }))
);
const InsightsPage = lazy(() =>
  import('../pages/InsightsPage').then((m) => ({ default: m.InsightsPage }))
);
const ImportsPage = lazy(() =>
  import('../pages/ImportsPage').then((m) => ({ default: m.ImportsPage }))
);
const InvoicesPage = lazy(() =>
  import('../pages/InvoicesPage').then((m) => ({ default: m.InvoicesPage }))
);
const SchemesPage = lazy(() =>
  import('../pages/SchemesPage').then((m) => ({ default: m.SchemesPage }))
);
const ProductsPage = lazy(() =>
  import('../pages/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);

const PLACEHOLDER_MODULES = [];

function RouteFallback() {
  const { t } = useTranslation();
  return <LoadingState message={t('common.loading')} />;
}

/**
 * Central route configuration with guards separating logged-out, guest, and registered access.
 */
export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path={ROUTES.LANDING} element={<LandingPage />} />

        <Route element={<RedirectIfRegistered />}>
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path={ROUTES.VERIFY_OTP} element={<VerifyOtpPage />} />
        </Route>

        <Route element={<RequireAppAccess />}>
          <Route path={ROUTES.APP_ROOT} element={<AppShell />}>
            <Route index element={<Navigate to={ROUTES.ASSISTANT} replace />} />

            {/* Accessible to both Guest and Registered users */}
            <Route path="assistant" element={<AssistantPage />} />

            {/* Restricted to Registered users; Guests see a friendly registration prompt */}
            <Route element={<RequireRegisteredRoute />}>
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="transactions" element={<TransactionsPage />} />
              <Route path="insights" element={<InsightsPage />} />
              <Route path="imports" element={<ImportsPage />} />
              <Route path="invoices" element={<InvoicesPage />} />
              <Route path="schemes" element={<SchemesPage />} />
              <Route path="products" element={<ProductsPage />} />
              <Route path="khata" element={<KhataPage />} />
              <Route path="customers" element={<CustomersPage />} />
              <Route
                path="customers/:id"
                element={<PartyDetailPage expectedType="customer" />}
              />
              <Route path="suppliers" element={<SuppliersPage />} />
              <Route
                path="suppliers/:id"
                element={<PartyDetailPage expectedType="supplier" />}
              />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />

              {PLACEHOLDER_MODULES.map((mod) => (
                <Route
                  key={mod.path}
                  path={mod.path}
                  element={
                    <ModulePlaceholderPage
                      labelKey={mod.labelKey}
                      icon={mod.icon}
                    />
                  }
                />
              ))}
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
