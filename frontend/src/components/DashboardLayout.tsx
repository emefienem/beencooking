import {
  BarChart3,
  CreditCard,
  Home,
  Key,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Webhook,
  X,
  AlertCircle,
  CheckCircle,
  Zap,
  RotateCcw,
  Scale,
  User,
  Shield,
  DollarSign,
  Activity,
} from "lucide-react";
import { useState, useEffect } from "react";
import api from "../api/client";
import { useMerchant } from "@/context/AuthContext";
import { useAuthQuery } from "@/queries/useAuthQuery";

// const DashboardPage = React.lazy(() => import("../pages/DashboardPage"));
// const TransactionsPage = React.lazy(() => import("../pages/TransactionPage"));
// const CreatePaymentPage = React.lazy(
//   () => import("../pages/payments/CreatePaymentPage")
// );
// const DisputesPage = React.lazy(() => import("../pages/disputes/DisputePage"));
// const ApiKeysPage = React.lazy(() => import("../pages/ApiKeyPage"));
// const RefundsPage = React.lazy(() => import("../pages/RefundPage"));
// import ProfilePage from "@/pages/ProfilePage";
// import RiskIntelligencePage from "@/pages/RiskIntelligencePage";
// import SavingsDashboard from "@/pages/SavingsDashboard";
// import AuditLogsPage from "@/pages/AuditLogPage";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
// const AnalyticsPage = React.lazy(() => import("../pages/Analytics"));
// const WebhookManagement = React.lazy(() => import("../pages/WebhookPage"));

function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  // const [currentPage, setCurrentPage] = useState("dashboard");
  const [environment, setEnvironment] = useState(api.getEnvironment());
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState("");

  const merchant = useMerchant();
  const { isLoading } = useAuthQuery();
  const navigate = useNavigate();
  const location = useLocation();

  if (isLoading) {
    // lightweight skeleton for LCP
    return (
      <div className="min-h-screen p-8">
        <div className="h-8 bg-gray-200 rounded w-1/3 mb-4 animate-pulse" />
        <div className="h-6 bg-gray-200 rounded w-1/4 mb-2 animate-pulse" />
        <div className="h-6 bg-gray-200 rounded w-1/2 animate-pulse" />
      </div>
    );
  }
  // const merchantData = merchant || merchant;
  const canUseLive = merchant?.canUseLive || false;
  // const isVerified = merchantData?.isVerified || false;
  // const kycStatus = merchantData?.kycStatus || "NOT_STARTED";

  useEffect(() => {
    setEnvironment(api.getEnvironment());
  }, []);

  const handleEnvironmentSwitch = async (newEnv: "test" | "live") => {
    if (newEnv === environment) return;

    setSwitching(true);
    setSwitchError("");

    try {
      await api.setEnvironment(newEnv);
      setEnvironment(newEnv);
      window.location.reload();
    } catch (error: any) {
      setSwitchError(error.message || "Failed to switch environment");
      setSwitching(false);
    }
  };

  const navigation = [
    { path: "dashboard", name: "Dashboard", icon: Home },
    { path: "transactions", name: "Transactions", icon: Receipt },
    { path: "analytics", name: "Analytics", icon: BarChart3 },
    { path: "payment-link", name: "Create Payment", icon: CreditCard },
    { path: "risk-intelligence", name: "Risk Intelligence", icon: Shield },
    { path: "savings", name: "Savings", icon: DollarSign },
    { path: "refunds", name: "Refunds", icon: RotateCcw },
    { path: "dispute", name: "Dispute", icon: Scale },
    { path: "api-keys", name: "API Keys", icon: Key },
    { path: "webhooks", name: "Webhooks", icon: Webhook },
    { path: "audit-logs", name: "Audit Logs", icon: Activity },
    { path: "profile", name: "Profile", icon: User },
    { path: "settings", name: "Settings", icon: Settings },
  ];

  const getEnvironmentBadge = () => {
    if (environment === "live") {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 bg-green-100 text-green-800 rounded-full text-xs font-bold border border-green-300">
          <Zap className="w-3 h-3" />
          <span>LIVE MODE</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-100 text-blue-800 rounded-full text-xs font-bold border border-blue-300">
        <AlertCircle className="w-3 h-3" />
        <span>TEST MODE</span>
      </div>
    );
  };

  const currentPath = location.pathname.split("/").pop();
  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">
      {/* Mobile sidebar */}
      <div
        className={`fixed inset-0 z-40 bg-gray-900 text-white transform transition-transform duration-300 lg:hidden ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <CreditCard className="w-8 h-8" />
            <span className="text-xl font-bold">PaymentFlow</span>
          </div>
          <button onClick={() => setSidebarOpen(false)}>
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="px-4 py-2">{getEnvironmentBadge()}</div>

        <nav className="mt-4 flex flex-col gap-1 px-2">
          {navigation.map((item) => (
            <button
              key={item.path}
              onClick={() => {
                navigate(`/dashboard/${item.path}`);
                setSidebarOpen(false);
              }}
              className={`flex items-center gap-3 p-3 w-full text-left hover:bg-gray-800 rounded transition-colors ${
                currentPath === item.path ? "bg-gray-800" : ""
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span>{item.name}</span>
            </button>
          ))}
        </nav>
        <div className="absolute bottom-4 left-4 right-4">
          <button
            onClick={() => {
              localStorage.clear();
              window.location.reload();
            }}
            className="flex items-center gap-3 p-3 w-full text-left hover:bg-gray-800 rounded"
          >
            <LogOut className="w-5 h-5" /> <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Desktop sidebar */}
      <div
        className={`hidden lg:flex flex-col shrink-0 bg-gray-900 text-white h-screen transition-all duration-300 ${
          sidebarExpanded ? "w-64" : "w-20"
        }`}
      >
        <div className="p-4 flex items-center justify-between">
          <div
            className={`flex items-center gap-3 ${
              !sidebarExpanded && "justify-center"
            }`}
          >
            <CreditCard className="w-8 h-8" />
            {sidebarExpanded && (
              <span className="text-xl font-bold">PaymentFlow</span>
            )}
          </div>
          <button onClick={() => setSidebarExpanded(!sidebarExpanded)}>
            {sidebarExpanded ? (
              <X className="w-6 h-6" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>

        {sidebarExpanded && (
          <div className="px-4 pb-4">{getEnvironmentBadge()}</div>
        )}

        <div className="flex-1 flex flex-col overflow-y-auto">
          <nav className="mt-4 flex flex-col gap-1 px-2">
            {navigation.map((item) => (
              <button
                key={item.path}
                onClick={() => navigate(`/dashboard/${item.path}`)}
                className={`flex items-center gap-3 p-3 w-full text-left hover:bg-gray-800 rounded transition-colors ${
                  currentPath === item.path ? "bg-gray-800" : ""
                }`}
                title={!sidebarExpanded ? item.name : undefined}
              >
                <item.icon className="w-5 h-5" />
                {sidebarExpanded && <span>{item.name}</span>}
              </button>
            ))}
          </nav>
          <div className="mt-auto p-4">
            <button
              onClick={() => {
                localStorage.clear();
                window.location.reload();
              }}
              className="flex items-center gap-3 p-3 w-full text-left hover:bg-gray-800 rounded"
            >
              <LogOut className="w-5 h-5" />
              {sidebarExpanded && <span>Logout</span>}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="bg-white shadow-sm">
          <div className="p-4 flex items-center justify-between border-b border-gray-200">
            <div className="flex items-center gap-3">
              <button
                className="lg:hidden p-2 rounded hover:bg-gray-100"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="w-6 h-6" />
              </button>
              <h2 className="text-2xl font-bold text-gray-900">
                {navigation.find((n) => n.path === currentPath)?.name}
              </h2>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600 hidden md:block">
                {merchant?.businessName}
              </span>
              <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white font-semibold">
                {merchant?.businessName?.charAt(0)?.toUpperCase() || "M"}
              </div>
            </div>
          </div>

          {/* Environment Switcher */}
          <div className="bg-linear-to-r from-gray-50 to-gray-100 px-4 py-3 border-b border-gray-200">
            <div className="max-w-7xl mx-auto">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-gray-700">
                      Environment:
                    </span>
                    {getEnvironmentBadge()}
                  </div>
                  <p className="text-xs text-gray-600">
                    {environment === "live"
                      ? "Processing real transactions with actual money"
                      : "Using simulated payments (no real money)"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleEnvironmentSwitch("test")}
                    disabled={switching || environment === "test"}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                      environment === "test"
                        ? "bg-blue-600 text-white shadow-md"
                        : "bg-white text-gray-700 border-2 border-gray-200 hover:border-blue-600"
                    } disabled:opacity-50`}
                  >
                    <AlertCircle className="w-4 h-4" />
                    <span className="hidden sm:inline">Test</span>
                  </button>

                  <button
                    onClick={() => handleEnvironmentSwitch("live")}
                    disabled={
                      switching || environment === "live" || !canUseLive
                    }
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                      environment === "live"
                        ? "bg-green-600 text-white shadow-md"
                        : canUseLive
                        ? "bg-white text-gray-700 border-2 border-gray-200 hover:border-green-600"
                        : "bg-gray-100 text-gray-400 border-2 border-gray-200 cursor-not-allowed"
                    } disabled:opacity-50`}
                  >
                    <Zap className="w-4 h-4" />
                    <span className="hidden sm:inline">Live</span>
                  </button>
                </div>
              </div>

              {switchError && (
                <div className="mt-3 p-3 bg-red-50 border-l-4 border-red-400 rounded">
                  <div className="flex items-center">
                    <AlertCircle className="w-4 h-4 text-red-600 mr-2" />
                    <p className="text-sm text-red-700 font-medium">
                      {switchError}
                    </p>
                  </div>
                </div>
              )}

              {!canUseLive && (
                <div className="mt-3 p-3 bg-yellow-50 border-l-4 border-yellow-400 rounded">
                  <div className="flex items-start">
                    <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 mr-2 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-yellow-800 mb-1">
                        Live Mode Locked
                      </p>
                      <p className="text-xs text-yellow-700">
                        Complete KYC verification to process real payments.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {environment === "live" && canUseLive && (
                <div className="mt-3 p-3 bg-green-50 border-l-4 border-green-400 rounded">
                  <div className="flex items-center">
                    <CheckCircle className="w-4 h-4 text-green-600 mr-2" />
                    <p className="text-sm text-green-700">
                      You can now perform <strong>real payments</strong>
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Page Content */}
        <div className="flex-1 overflow-auto p-6">
          {/* {currentPage === "dashboard" && <DashboardPage merchant={merchant} />}
          {currentPage === "transactions" && (
            <TransactionsPage merchant={merchant} />
          )}
          {currentPage === "analytics" && <AnalyticsPage merchant={merchant} />}
          {currentPage === "payment-link" && (
            <CreatePaymentPage merchant={merchant} />
          )}
          {currentPage === "risk-intelligence" && (
            <RiskIntelligencePage merchant={merchant} />
          )}
          {currentPage === "savings" && (
            <SavingsDashboard merchant={merchant} />
          )}
          {currentPage === "refunds" && <RefundsPage />}
          {currentPage === "dispute" && <DisputesPage />}
          {currentPage === "api-keys" && <ApiKeysPage />}
          {currentPage === "webhooks" && <WebhookManagement />}
          {currentPage === "audit-logs" && <AuditLogsPage />}
          {currentPage === "profile" && <ProfilePage merchant={merchant} />} */}
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export default DashboardLayout;
