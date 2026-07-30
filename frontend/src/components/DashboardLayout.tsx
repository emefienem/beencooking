import {
  BarChart3,
  CreditCard,
  Home,
  Key,
  Receipt,
  Settings,
  Webhook,
  RotateCcw,
  Scale,
  Shield,
  DollarSign,
  Activity,
} from "lucide-react";

import { useMerchant } from "@/context/AuthContext";
import { useAuthQuery } from "@/queries/useAuthQuery";
import { Outlet, useLocation } from "react-router-dom";
import { DashboardSidebar } from "./DashboardSidebar";

function DashboardLayout() {
  const merchant = useMerchant();
  const { isLoading } = useAuthQuery();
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

  const navigation = [
    { path: "", name: "Dashboard", icon: Home },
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
    { path: "settings", name: "Settings", icon: Settings },
  ];

  const currentPath = location.pathname.split("/").pop();
  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">
      <DashboardSidebar />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="bg-white shadow-sm">
          <div className="p-4 flex items-center justify-between border-b border-gray-200">
            <div className="flex items-center gap-3">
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
        </div>

        <div className="flex-1 overflow-auto p-6">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export default DashboardLayout;
