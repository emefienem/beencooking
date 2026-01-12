import { Routes, Route } from "react-router-dom";
import PrivateRoute from "./components/PrivateRoute";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import PaymentCheckout from "./pages/payments/CheckoutPage";
import ReportDisputePage from "./pages/disputes/ReportDisputePage";
import React, { Suspense } from "react";
import { RefreshCw } from "lucide-react";

// import DashboardLayout from "./components/DashboardLayout";
const DashboardLayout = React.lazy(
  () => import("./components/DashboardLayout")
);
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/pay/:env/:paymentIntentId" element={<PaymentCheckout />} />
      <Route path="/report-dispute" element={<ReportDisputePage />} />

      {/* <Route
        path="/dashboard/*"
        element={
          <PrivateRoute>
            <DashboardLayout />
          </PrivateRoute>
        }
      /> */}
      <Route
        path="/dashboard/*"
        element={
          <Suspense
            fallback={
              <div className="p-10 flex justify-center">
                <RefreshCw className="animate-spin w-6 h-6 text-indigo-600" />
              </div>
            }
          >
            <PrivateRoute>
              <DashboardLayout />
            </PrivateRoute>
          </Suspense>
        }
      />
    </Routes>
  );
}
