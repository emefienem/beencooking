import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AdminLogin } from "./pages/AdminLoginPage";
import { AdminDashboard } from "./components/DashboardLayout";
import { AdminAuthContext } from "./context/AuthContext";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { DashboardOverview } from "./pages/Dashboard";
import AdminEarlyAccess from "./pages/AdminEarlyAccess";
import { MerchantsPage } from "./pages/MerchantPage";
import { TransactionsPage } from "./pages/TransactionPage";
import KYCQueuePage from "./pages/AdminKycPage";
import KYCDetailPage from "./pages/KycDetailMerchant";
import { ProtectedRoute } from "./components/ProtectedRoutes";
import { CompliancePage } from "./pages/CompliancePage";
import { queryClient } from "./queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import AdminDisputesPage from "./pages/AdminDisputePage";

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("admin_token");
    if (token) {
      setIsAuthenticated(true);
    }
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  // if (!isAuthenticated) {
  //   return <AdminLogin onLoginSuccess={() => setIsAuthenticated(true)} />;
  // }

  // return (
  //   <AdminAuthContext.Provider value={{ isAuthenticated, setIsAuthenticated }}>
  //     <AdminDashboard />
  //   </AdminAuthContext.Provider>
  // );
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster />
      <AdminAuthContext.Provider
        value={{ isAuthenticated, setIsAuthenticated }}
      >
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/admin/login" replace />} />
            <Route
              path="/admin/login"
              element={
                <AdminLogin onLoginSuccess={() => setIsAuthenticated(true)} />
              }
            />

            <Route
              path="/admin/*"
              element={
                <ProtectedRoute>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardOverview />} />
              <Route path="early-access" element={<AdminEarlyAccess />} />
              <Route path="merchants" element={<MerchantsPage />} />
              <Route path="disputes" element={<AdminDisputesPage />} />
              <Route path="compliance" element={<CompliancePage />} />
              <Route path="transactions" element={<TransactionsPage />} />

              <Route path="kyc" element={<KYCQueuePage />} />

              <Route path="kyc/:merchantId" element={<KYCDetailPage />} />
              {/* <Route path="risk" />
          <Route path="webhooks" />
          <Route path="audit-logs" />
          <Route path="settings" /> */}
            </Route>
          </Routes>
        </BrowserRouter>
      </AdminAuthContext.Provider>
    </QueryClientProvider>
  );
}

export default App;
