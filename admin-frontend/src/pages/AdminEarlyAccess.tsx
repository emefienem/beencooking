import { useState, useEffect } from "react";
import {
  Download,
  Search,
  Calendar,
  Mail,
  User,
  Globe,
  MessageSquare,
  TrendingUp,
  Users,
  RefreshCw,
} from "lucide-react";
import { api } from "../api/client";
import type {
  EarlyAccessRequest,
  EarlyAccessResponse,
  EarlyAccessStats,
} from "../types/index.types";

const AdminEarlyAccess = () => {
  const [requests, setRequests] = useState<EarlyAccessRequest[]>([]);
  const [stats, setStats] = useState<EarlyAccessStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: "",
    role: "",
    country: "",
    limit: 50,
    offset: 0,
  });
  const [total, setTotal] = useState(0);

  const normalizeRole = (
    role: string
  ): "merchant" | "developer" | "individual" => {
    const mapping: Record<string, "merchant" | "developer" | "individual"> = {
      "Merchant / Business owner": "merchant",
      "Developer / Engineer": "developer",
      "Individual / Other": "individual",
    };
    return mapping[role] || "individual";
  };

  const getRoleBadgeColor = (role: "merchant" | "developer" | "individual") => {
    const colors: Record<typeof role, string> = {
      merchant: "bg-blue-100 text-blue-700",
      developer: "bg-purple-100 text-purple-700",
      individual: "bg-green-100 text-green-700",
    };
    return colors[role];
  };

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const response = (await api.getEarlyAccessRequests(
        filters
      )) as EarlyAccessResponse;

      setRequests(response.requests || []);
      setTotal(response.total || 0);
    } catch (error) {
      console.error("Failed to fetch requests:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = (await api.getEarlyAccessStats()) as EarlyAccessStats;
      setStats(response);
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchStats();
  }, [filters]);

  const handleExport = async () => {
    try {
      await api.exportEarlyAccessRequests(filters);
    } catch (error) {
      console.error("Failed to export:", error);
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const normalizeRoleForStats = (role: string): string => {
    const mapping: Record<string, string> = {
      "Merchant / Business owner": "merchant",
      "Developer / Engineer": "developer",
      "Individual / Other": "individual",
    };
    return mapping[role] || "individual";
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Early Access Requests
          </h1>
          <p className="text-gray-600">
            Manage and track early access signups for EBINUM
          </p>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 text-sm font-medium">
                  Total Requests
                </span>
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">
                {stats.total}
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 text-sm font-medium">
                  Last 7 Days
                </span>
                <TrendingUp className="w-5 h-5 text-green-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">
                {stats.last7Days}
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 text-sm font-medium">
                  Last 30 Days
                </span>
                <Calendar className="w-5 h-5 text-purple-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">
                {stats.last30Days}
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 text-sm font-medium">
                  Merchants
                </span>
                <User className="w-5 h-5 text-orange-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">
                {stats.byRole.find(
                  (r) => normalizeRoleForStats(r.role) === "merchant"
                )?.count || 0}
              </div>
            </div>
          </div>
        )}

        {/* Filters & Actions */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search email..."
                value={filters.search}
                onChange={(e) =>
                  setFilters({ ...filters, search: e.target.value, offset: 0 })
                }
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Role Filter */}
            <select
              value={filters.role}
              onChange={(e) =>
                setFilters({ ...filters, role: e.target.value, offset: 0 })
              }
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Roles</option>
              <option value="merchant">Merchant</option>
              <option value="developer">Developer</option>
              <option value="individual">Individual</option>
            </select>

            {/* Country Filter */}
            <select
              value={filters.country}
              onChange={(e) =>
                setFilters({ ...filters, country: e.target.value, offset: 0 })
              }
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Countries</option>
              <option value="DE">🇩🇪 Germany</option>
              <option value="FR">🇫🇷 France</option>
              <option value="IT">🇮🇹 Italy</option>
              <option value="ES">🇪🇸 Spain</option>
              <option value="NL">🇳🇱 Netherlands</option>
              <option value="BE">🇧🇪 Belgium</option>
              <option value="AT">🇦🇹 Austria</option>
              <option value="IE">🇮🇪 Ireland</option>
              <option value="PT">🇵🇹 Portugal</option>
              <option value="other">Other</option>
            </select>

            {/* Actions */}
            <div className="flex gap-2">
              <button
                onClick={fetchRequests}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
              </button>
              <button
                onClick={handleExport}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
            </div>
          </div>
        </div>

        {/* Requests Table */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Country
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Message
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Created At
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-gray-500"
                    >
                      <div className="flex items-center justify-center">
                        <RefreshCw className="w-6 h-6 animate-spin" />
                        <span className="ml-2">Loading...</span>
                      </div>
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-gray-500"
                    >
                      No requests found
                    </td>
                  </tr>
                ) : (
                  requests.map((request) => (
                    <tr
                      key={request.id}
                      className="hover:bg-gray-50 transition"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <Mail className="w-4 h-4 text-gray-400 mr-2" />
                          <span className="text-sm font-medium text-gray-900">
                            {request.email}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${getRoleBadgeColor(
                            normalizeRole(request.role)
                          )}`}
                        >
                          {request.role}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center text-sm text-gray-900">
                          <Globe className="w-4 h-4 text-gray-400 mr-2" />
                          {request.country}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {request.message ? (
                          <div className="flex items-start text-sm text-gray-600 max-w-md">
                            <MessageSquare className="w-4 h-4 text-gray-400 mr-2 mt-0.5 shrink-0" />
                            <span className="line-clamp-2">
                              {request.message}
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400 italic">
                            No message
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatDate(request.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!loading && requests.length > 0 && (
            <div className="bg-gray-50 px-6 py-4 border-t border-gray-200 flex items-center justify-between">
              <div className="text-sm text-gray-700">
                Showing {filters.offset + 1} to{" "}
                {Math.min(filters.offset + filters.limit, total)} of {total}{" "}
                results
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    setFilters({
                      ...filters,
                      offset: Math.max(0, filters.offset - filters.limit),
                    })
                  }
                  disabled={filters.offset === 0}
                  className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  onClick={() =>
                    setFilters({
                      ...filters,
                      offset: filters.offset + filters.limit,
                    })
                  }
                  disabled={filters.offset + filters.limit >= total}
                  className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminEarlyAccess;
