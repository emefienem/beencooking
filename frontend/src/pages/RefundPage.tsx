import { useEffect, useState } from "react";
import {
  RefreshCw,
  Search,
  Filter,
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
  ArrowLeft,
} from "lucide-react";
import api from "@/api/client";

/* =======================
   Types
======================= */

type RefundStatus = "SUCCEEDED" | "PENDING" | "FAILED";

interface Refund {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason: string;
  notes?: string;
  environment: string;
  createdAt: string;
  processedAt?: string;
  transaction: {
    id: string;
    amount: number;
    status: string;
    customerRef?: string;
    paymentMethod?: string;
    description?: string;
    createdAt: string;
  };
}

interface RefundListResponse {
  refunds: Refund[];
  total: number;
  limit: number;
  offset: number;
}

/* =======================
   Page
======================= */

const RefundsPage = () => {
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRefund, setSelectedRefund] = useState<Refund | null>(null);
  const [currentEnv, setCurrentEnv] = useState<string>("test");
  const [showFilters, setShowFilters] = useState(false);

  const [pagination, setPagination] = useState({
    total: 0,
    limit: 50,
    offset: 0,
  });

  const [filters, setFilters] = useState({
    status: "",
    transactionId: "",
    startDate: "",
    endDate: "",
  });

  useEffect(() => {
    loadRefunds();
  }, []);

  /* =======================
     Data
  ======================= */

  const loadRefunds = async (newFilters = filters, offset = 0) => {
    try {
      setLoading(true);

      const params: any = {
        ...newFilters,
        limit: pagination.limit,
        offset,
      };

      Object.keys(params).forEach((k) => {
        if (!params[k]) delete params[k];
      });

      const response = await api.getRefunds(params);

      /**
       * response = {
       *  success,
       *  environment,
       *  data: { refunds, total, limit, offset }
       * }
       */
      console.log(response);
      const data: RefundListResponse = response.data;

      setRefunds(data.refunds);
      setPagination({
        total: data.total,
        limit: data.limit,
        offset: data.offset,
      });
      setCurrentEnv(response.environment);
    } catch (err) {
      console.error("Failed to load refunds", err);
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = async (id: string) => {
    try {
      const response = await api.getRefundById(id);
      setSelectedRefund(response.data);
      setCurrentEnv(response.environment);
    } catch (err) {
      console.error("Failed to fetch refund", err);
    }
  };

  /* =======================
     Helpers
  ======================= */

  const formatCurrency = (amount: number, currency = "USD") =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(amount);

  const formatDate = (date: string) => new Date(date).toLocaleString();

  const getStatusIcon = (status: RefundStatus) => {
    switch (status) {
      case "SUCCEEDED":
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case "PENDING":
        return <Clock className="w-5 h-5 text-yellow-600" />;
      case "FAILED":
        return <XCircle className="w-5 h-5 text-red-600" />;
      default:
        return <AlertCircle className="w-5 h-5 text-gray-400" />;
    }
  };

  const getStatusBadge = (status: RefundStatus) => {
    const map = {
      SUCCEEDED: "bg-green-100 text-green-800",
      PENDING: "bg-yellow-100 text-yellow-800",
      FAILED: "bg-red-100 text-red-800",
    };
    return map[status] ?? "bg-gray-100 text-gray-700";
  };

  if (selectedRefund) {
    return (
      <RefundDetailsView
        refund={selectedRefund}
        onBack={() => setSelectedRefund(null)}
      />
    );
  }

  /* =======================
     Render
  ======================= */

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between mb-6">
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <RefreshCw className="w-7 h-7 text-blue-600" />
            Refunds
          </h1>

          <div
            className={`px-4 py-2 rounded-lg text-sm ${
              currentEnv === "live"
                ? "bg-green-100 text-green-800"
                : "bg-blue-100 text-blue-800"
            }`}
          >
            {currentEnv.toUpperCase()} MODE
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white border rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-gray-400" />
              <input
                className="text-sm outline-none"
                placeholder="Transaction ID"
                value={filters.transactionId}
                onChange={(e) =>
                  setFilters({ ...filters, transactionId: e.target.value })
                }
                onKeyDown={(e) => e.key === "Enter" && loadRefunds()}
              />
            </div>

            <button
              onClick={() => setShowFilters(!showFilters)}
              className="flex items-center gap-2 text-sm border px-3 py-1 rounded-lg"
            >
              <Filter className="w-4 h-4" /> Filters
            </button>
          </div>

          {showFilters && (
            <div className="grid md:grid-cols-3 gap-4 mt-4">
              <select
                className="border rounded-lg px-3 py-2 text-sm"
                value={filters.status}
                onChange={(e) =>
                  setFilters({ ...filters, status: e.target.value })
                }
              >
                <option value="">All Status</option>
                <option value="SUCCEEDED">Succeeded</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
              </select>

              <input
                type="date"
                className="border rounded-lg px-3 py-2 text-sm"
                onChange={(e) =>
                  setFilters({ ...filters, startDate: e.target.value })
                }
              />

              <input
                type="date"
                className="border rounded-lg px-3 py-2 text-sm"
                onChange={(e) =>
                  setFilters({ ...filters, endDate: e.target.value })
                }
              />

              <button
                onClick={() => loadRefunds(filters, 0)}
                className="bg-blue-600 text-white rounded-lg px-4 py-2 text-sm"
              >
                Apply
              </button>
            </div>
          )}
        </div>

        {/* Table */}
        <div className="bg-white border rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-10 flex justify-center">
              <RefreshCw className="animate-spin w-6 h-6 text-blue-600" />
            </div>
          ) : refunds.length === 0 ? (
            <div className="p-10 text-center text-gray-500">
              No refunds found
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-6 py-3 text-left">Refund</th>
                  <th className="px-6 py-3 text-left">Transaction</th>
                  <th className="px-6 py-3 text-left">Amount</th>
                  <th className="px-6 py-3 text-left">Status</th>
                  <th className="px-6 py-3 text-left">Date</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {refunds.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono flex items-center gap-2">
                      {getStatusIcon(r.status)} {r.id}
                    </td>
                    <td className="px-6 py-4 font-mono">{r.transactionId}</td>
                    <td className="px-6 py-4">
                      {formatCurrency(r.amount, r.currency)}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`text-xs px-2 py-1 rounded-full ${getStatusBadge(
                          r.status
                        )}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">{formatDate(r.createdAt)}</td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleViewDetails(r.id)}
                        className="text-blue-600 text-sm font-medium"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

/* =======================
   Details View
======================= */

const RefundDetailsView = ({
  refund,
  onBack,
}: {
  refund: Refund;
  onBack: () => void;
}) => {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <button
        onClick={onBack}
        className="flex items-center gap-2 mb-4 text-sm text-gray-600"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="bg-white border rounded-lg p-6">
        <h2 className="text-xl font-bold mb-2">Refund Details</h2>
        <p className="font-mono text-gray-500 mb-4">{refund.id}</p>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Amount</span>
            <p className="font-semibold">
              {refund.amount} {refund.currency}
            </p>
          </div>

          <div>
            <span className="text-gray-500">Status</span>
            <p>{refund.status}</p>
          </div>

          <div>
            <span className="text-gray-500">Transaction</span>
            <p className="font-mono">{refund.transactionId}</p>
          </div>

          <div>
            <span className="text-gray-500">Created</span>
            <p>{new Date(refund.createdAt).toLocaleString()}</p>
          </div>
        </div>

        <div className="mt-4">
          <span className="text-gray-500 text-sm">Reason</span>
          <p>{refund.reason}</p>
        </div>

        {refund.notes && (
          <div className="mt-4">
            <span className="text-gray-500 text-sm">Notes</span>
            <p>{refund.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RefundsPage;
