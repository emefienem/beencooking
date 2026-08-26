import { useEffect, useState } from "react";
import { api } from "../api/client";
import { Link, useNavigate, useLocation, Outlet } from "react-router-dom";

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

export const AdminDashboard = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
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
    navigate("/admin/login");
  };

  const navigation = [
    {
      id: "dashboard",
      name: "Dashboard",
      icon: Home,
      path: "/admin",
    },
    {
      id: "early-access",
      name: "Early Access",
      icon: Activity,
      path: "/admin/early-access",
    },
    {
      id: "merchants",
      name: "Merchants",
      icon: Users,
      path: "/admin/merchants",
    },
    {
      id: "disputes",
      name: "Disputes",
      icon: Users,
      path: "/admin/disputes",
    },
    {
      id: "compliance",
      name: "Compliance",
      icon: Users,
      path: "/admin/compliance",
    },
    {
      id: "kyc",
      name: "KYC",
      icon: Shield,
      path: "/admin/kyc",
    },
    {
      id: "transactions",
      name: "Transactions",
      icon: Activity,
      path: "/admin/transactions",
    },
    { id: "risk", name: "Risk Engine", icon: Shield, path: "/admin/risk" },
    { id: "webhooks", name: "Webhooks", icon: Bell, path: "/admin/webhooks" },
    {
      id: "audit",
      name: "Audit Logs",
      icon: FileText,
      path: "/admin/audit-logs",
    },
    {
      id: "settings",
      name: "Settings",
      icon: Settings,
      path: "/admin/settings",
    },
  ];

  const current = navigation.find((n) => location.pathname.startsWith(n.path));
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
            <Link
              to={item.path}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg ${
                location.pathname.startsWith(item.path)
                  ? "bg-indigo-600 text-white"
                  : "text-gray-300 hover:bg-gray-800"
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.name}
            </Link>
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
              {current?.name}
            </h1>

            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 bg-indigo-100 text-indigo-800 rounded-full text-xs font-semibold">
                {profile?.role || "ADMIN"}
              </div>
            </div>
          </div>
        </div>

        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
