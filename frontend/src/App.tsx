import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import LoginPage from "./pages/LoginPage";
import PaymentCheckout from "./pages/payments/CheckoutPage";
import DashboardLayout from "./components/DashboardLayout";
import api from "./api/client";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState, useEffect } from "react";
import ReportDisputePage from "./pages/disputes/ReportDisputePage";

const queryClient = new QueryClient();

// Create Auth Context
const AuthContext = createContext<{
  isAuthenticated: boolean;
  setIsAuthenticated: (value: boolean) => void;
}>({
  isAuthenticated: false,
  setIsAuthenticated: () => {},
});

export const useAuth = () => useContext(AuthContext);

function PrivateApp() {
  const { setIsAuthenticated } = useAuth();

  const useMerchant = () => {
    return useQuery({
      queryKey: ["me", "merchant"],
      queryFn: api.getMerchant,
      staleTime: 1000 * 60 * 5,
      retry: 1,
      retryDelay: 500,
    });
  };

  const { data: merchant, isLoading, isError, error } = useMerchant();

  console.log("PrivateApp state:", { merchant, isLoading, isError, error });

  // Handle auth errors in useEffect to avoid setState during render
  useEffect(() => {
    if (isError) {
      console.error("Failed to load merchant:", error);
      localStorage.clear();
      setIsAuthenticated(false);
    }
  }, [isError, error, setIsAuthenticated]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (isError || !merchant) {
    return <Navigate to="/login" replace />;
  }

  return <DashboardLayout merchant={merchant} />;
}

function AppRoutes() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" /> : <LoginPage />}
      />
      <Route path="/pay/:env/:paymentIntentId" element={<PaymentCheckout />} />
      <Route path="/report-dispute" element={<ReportDisputePage />} />
      <Route
        path="/*"
        element={isAuthenticated ? <PrivateApp /> : <Navigate to="/login" />}
      />
      {/* <Route
        path="/profile"
        element={isAuthenticated ? <ProfilePage /> : <Navigate to="/login" />}
      />
      <Route
        path="/settings"
        element={isAuthenticated ? <SettingsPage /> : <Navigate to="/login" />}
      /> */}
    </Routes>
  );
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem("access_token")
  );

  // Listen for storage changes
  useEffect(() => {
    const checkAuth = () => {
      const hasToken = !!localStorage.getItem("access_token");
      setIsAuthenticated(hasToken);
    };

    // Check on mount
    checkAuth();

    // listen for storage events (from other tabs)
    window.addEventListener("storage", checkAuth);

    return () => {
      window.removeEventListener("storage", checkAuth);
    };
  }, []);

  return (
    <AuthContext.Provider value={{ isAuthenticated, setIsAuthenticated }}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Toaster position="top-right" />
          <AppRoutes />
        </BrowserRouter>
      </QueryClientProvider>
    </AuthContext.Provider>
  );
}

export default App;
