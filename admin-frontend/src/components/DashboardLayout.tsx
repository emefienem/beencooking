import { useEffect, useState } from "react";
import { api } from "../api/client";
import {
  Activity,
  Bell,
  FileText,
  Home,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { DashboardOverview } from "../pages/Dashboard";
import { MerchantsPage } from "../pages/MerchantPage";
import { TransactionsPage } from "../pages/TransactionPage";
import AdminEarlyAccess from "../pages/AdminEarlyAccess";

export const AdminDashboard = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState("dashboard");
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const data = await api.getProfile();
      setProfile(data);
    } catch (err) {
      console.error("Failed to load profile:", err);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    window.location.href = "/admin/login";
  };

  const navigation = [
    { id: "dashboard", name: "Dashboard", icon: Home },
    { id: "early-access", name: "Early Access", icon: Activity },
    { id: "merchants", name: "Merchants", icon: Users },
    { id: "transactions", name: "Transactions", icon: Activity },
    { id: "risk", name: "Risk Engine", icon: Shield },
    { id: "webhooks", name: "Webhooks", icon: Bell },
    { id: "audit", name: "Audit Logs", icon: FileText },
    { id: "settings", name: "Settings", icon: Settings },
  ];

  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-gray-900 text-white transform transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-indigo-400" />
            <span className="text-xl font-bold">Admin Panel</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden">
            <X className="w-6 h-6" />
          </button>
        </div>

        <nav className="p-4 space-y-2">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setCurrentPage(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                currentPage === item.id
                  ? "bg-indigo-600 text-white"
                  : "text-gray-300 hover:bg-gray-800"
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span>{item.name}</span>
            </button>
          ))}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-800">
          <div className="mb-3 px-4">
            <p className="text-sm font-medium text-white">{profile?.email}</p>
            <p className="text-xs text-gray-400">{profile?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 text-gray-300 hover:bg-gray-800 rounded-lg transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden lg:ml-64">
        {/* Top Bar */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-gray-100"
            >
              <Menu className="w-6 h-6" />
            </button>

            <h1 className="text-2xl font-bold text-gray-900">
              {navigation.find((n) => n.id === currentPage)?.name}
            </h1>

            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 bg-indigo-100 text-indigo-800 rounded-full text-xs font-semibold">
                {profile?.role || "ADMIN"}
              </div>
            </div>
          </div>
        </div>

        {/* Page Content */}
        <div className="flex-1 overflow-auto p-6">
          {currentPage === "dashboard" && <DashboardOverview />}
          {currentPage === "early-access" && <AdminEarlyAccess />}
          {currentPage === "merchants" && <MerchantsPage />}
          {currentPage === "transactions" && <TransactionsPage />}
          {currentPage === "risk" && (
            <div className="text-center py-12">
              <Shield className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                Risk Engine Controls
              </h3>
              <p className="text-gray-500">
                Configure fraud detection and risk thresholds
              </p>
            </div>
          )}
          {currentPage === "webhooks" && (
            <div className="text-center py-12">
              <Bell className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                Webhook Management
              </h3>
              <p className="text-gray-500">
                Monitor and manage webhook deliveries
              </p>
            </div>
          )}
          {currentPage === "audit" && (
            <div className="text-center py-12">
              <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                Audit Logs
              </h3>
              <p className="text-gray-500">
                View system activity and admin actions
              </p>
            </div>
          )}
          {currentPage === "settings" && (
            <div className="text-center py-12">
              <Settings className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                System Settings
              </h3>
              <p className="text-gray-500">Configure system-wide parameters</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
