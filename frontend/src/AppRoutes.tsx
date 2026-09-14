import { Routes, Route } from "react-router-dom";
import PrivateRoute from "./components/auth/PrivateRoute";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/auth/LoginPage";
import React, { Suspense } from "react";
import SubscriptionCheckout from "./pages/payments/SubscriptionCheckout";
import NotFoundPage from "./pages/NotFoundPage";
import ForgotPasswordPage from "./pages/auth/ForgotPassword";
import SupportPage from "./pages/SupportPage";
import ResetPasswordPage from "./pages/auth/ResetPassword";
import PaymentCompletePage from "./pages/payments/PaymentComplete";
import ProductsPage from "./pages/payments/ProductPage";
import { DashboardShellSkeleton } from "./components/dashboard/DashboardShellSkeleton";
import EarlyAccessPage from "./pages/EarlyAccessPage";
import ProviderRoutingSettings from "./pages/settings/ProviderRoutingSettings";
import { IS_DEMO } from "./config/app";
import DemoLandingPage from "./pages/DemoLandingPage";

const DashboardLayout = React.lazy(
  () => import("./components/DashboardLayout"),
);
const DashboardPage = React.lazy(() => import("./pages/DashboardPage"));
const TransactionsPage = React.lazy(() => import("./pages/TransactionPage"));
const AnalyticsPage = React.lazy(() => import("./pages/Analytics"));
const CreatePaymentPage = React.lazy(
  () => import("./pages/payments/CreatePaymentPage"),
);
const PaymentCheckout = React.lazy(
  () => import("./pages/payments/CheckoutPage"),
);
const RiskIntelligencePage = React.lazy(
  () => import("./pages/RiskIntelligencePage"),
);
const SavingsDashboard = React.lazy(() => import("./pages/SavingsDashboard"));
const RefundsPage = React.lazy(() => import("./pages/RefundPage"));
const ReportDisputePage = React.lazy(
  () => import("./pages/disputes/ReportDisputePage"),
);
const DisputesPage = React.lazy(() => import("./pages/disputes/DisputePage"));
const ApiKeysPage = React.lazy(() => import("./pages/ApiKeyPage"));
const WebhookManagement = React.lazy(() => import("./pages/WebhookPage"));
const KYCPage = React.lazy(() => import("./pages/settings/KycPage"));
const AuditLogsPage = React.lazy(() => import("./pages/AuditLogPage"));
const ProfilePage = React.lazy(() => import("./pages/settings/ProfilePage"));
const DocsPage = React.lazy(() => import("./pages/DocsPage"));
const SubscriptionsPage = React.lazy(() => import("./pages/SubscriptionPage"));
const SettingsPage = React.lazy(() => import("./pages/settings/SettingsPage"));
const PayoutsHistoryPage = React.lazy(
  () => import("./pages/settings/PayoutHistoryPage"),
);
const SecurityPage = React.lazy(() => import("./pages/settings/SecurityPage"));
const PayoutOnboardingCompletePage = React.lazy(
  () => import("./pages/settings/PayoutOnboardingCompletePage"),
);
const PayoutOnboardingRefreshPage = React.lazy(
  () => import("./pages/settings/PayoutOnboardingRefreshPage"),
);

export default function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={IS_DEMO ? <DemoLandingPage /> : <LandingPage />}
      />
      <Route path="/early-access" element={<EarlyAccessPage />} />
      <Route path="/docs" element={<DocsPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route path="/pay/:env/:paymentIntentId" element={<PaymentCheckout />} />
      <Route path="/payouts/complete" element={<PaymentCompletePage />} />

      <Route
        path="/subscribe/:env/:planId"
        element={<SubscriptionCheckout />}
      />

      <Route path="/report-dispute" element={<ReportDisputePage />} />
      <Route path="/support" element={<SupportPage />} />

      <Route
        path="/dashboard/*"
        element={
          <Suspense fallback={<DashboardShellSkeleton />}>
            <PrivateRoute>
              <DashboardLayout />
            </PrivateRoute>
          </Suspense>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="payment-link" element={<CreatePaymentPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="risk-intelligence" element={<RiskIntelligencePage />} />
        <Route path="savings" element={<SavingsDashboard />} />
        <Route path="refunds" element={<RefundsPage />} />
        <Route path="subscriptions" element={<SubscriptionsPage />} />
        <Route path="dispute" element={<DisputesPage />} />
        <Route path="api-keys" element={<ApiKeysPage />} />
        <Route path="webhooks" element={<WebhookManagement />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/profile" element={<ProfilePage />} />
        <Route path="settings/security" element={<SecurityPage />} />

        {!IS_DEMO && (
          <>
            <Route path="settings/kyc" element={<KYCPage />} />
            <Route path="settings/payout" element={<PayoutsHistoryPage />} />
            <Route
              path="settings/provider"
              element={<ProviderRoutingSettings />}
            />
            <Route
              path="settings/payouts/complete"
              element={<PayoutOnboardingCompletePage />}
            />
            <Route
              path="settings/payouts/refresh"
              element={<PayoutOnboardingRefreshPage />}
            />
          </>
        )}
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
