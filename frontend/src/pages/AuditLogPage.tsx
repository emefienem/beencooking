import React, { useState, useEffect } from "react";
import {
  Search,
  Filter,
  Download,
  RefreshCw,
  Clock,
  User,
  Activity,
} from "lucide-react";
import api from "../api/client";

interface AuditLog {
  id: string;
  action: string;
  actor: string;
  createdAt: string;
  metadata: Record<string, any>;
  ipAddress: string;
  environment: "LIVE" | "TEST";
}

const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterAction, setFilterAction] = useState("all");
  const [filterEnvironment, setFilterEnvironment] = useState("all");

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await api.getMyAuditlogs(100);
      setLogs(res.data.data);
    } catch (err) {
      console.error("Failed to fetch audit logs", err);
    } finally {
      setLoading(false);
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMs / 3600000);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleString();
  };

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.actor.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesAction = filterAction === "all" || log.action === filterAction;
    const matchesEnv =
      filterEnvironment === "all" || log.environment === filterEnvironment;
    return matchesSearch && matchesAction && matchesEnv;
  });

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action)));

  const exportLogs = () => {
    const csv = [
      ["Timestamp", "Action", "Actor", "Environment", "IP", "Metadata"],
      ...filteredLogs.map((log) => [
        log.createdAt,
        log.action,
        log.actor,
        log.environment,
        log.ipAddress,
        JSON.stringify(log.metadata),
      ]),
    ]
      .map((r) => r.join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString()}.csv`;
    a.click();
  };

  const getActionColor = (action: string) => {
    if (action.includes("CREATE")) return "text-green-600 bg-green-50";
    if (action.includes("DELETE")) return "text-red-600 bg-red-50";
    if (action.includes("UPDATE")) return "text-blue-600 bg-blue-50";
    if (action.includes("REFUND")) return "text-orange-600 bg-orange-50";
    return "text-gray-600 bg-gray-50";
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Audit Logs</h1>
          <p className="text-gray-600">
            Track all activities and changes in your merchant account
          </p>
        </div>

        {/* Filters and Actions */}
        <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
          <div className="flex flex-col lg:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Search by action or actor..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Action Filter */}
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <select
                value={filterAction}
                onChange={(e) => setFilterAction(e.target.value)}
                className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent appearance-none bg-white"
              >
                <option value="all">All Actions</option>
                {uniqueActions.map((action) => (
                  <option key={action} value={action}>
                    {action}
                  </option>
                ))}
              </select>
            </div>

            {/* Environment Filter */}
            <select
              value={filterEnvironment}
              onChange={(e) => setFilterEnvironment(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Environments</option>
              <option value="LIVE">Live</option>
              <option value="TEST">Test</option>
            </select>

            {/* Action Buttons */}
            <button
              onClick={fetchLogs}
              disabled={loading}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-2"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>

            <button
              onClick={exportLogs}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Export
            </button>
          </div>
        </div>

        {/* Logs Table */}
        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-12">
              <Activity className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600">No audit logs found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Timestamp
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actor
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Environment
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Clock className="w-4 h-4" />
                          {formatTimestamp(log.createdAt)}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${getActionColor(
                            log.action
                          )}`}
                        >
                          {log.action.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-900">
                            {log.actor.toUpperCase()}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            log.environment === "LIVE"
                              ? "bg-purple-100 text-purple-700"
                              : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {log.environment}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <details className="cursor-pointer">
                          <summary className="text-sm text-blue-600 hover:text-blue-800">
                            View metadata
                          </summary>
                          <pre className="mt-2 text-xs bg-gray-50 p-2 rounded overflow-auto max-w-md">
                            {JSON.stringify(log.metadata, null, 2)}
                          </pre>
                          <div className="mt-1 text-xs text-gray-500">
                            IP: {log.ipAddress}
                          </div>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Stats */}
        <div className="mt-4 text-sm text-gray-600 text-center">
          Showing {filteredLogs.length} of {logs.length} audit logs
        </div>
      </div>
    </div>
  );
};

export default AuditLogsPage;

// import React, { useState, useEffect } from 'react';
// import { Search, Filter, Download, RefreshCw, Clock, User, Activity } from 'lucide-react';

// // Mock API service - replace with your actual API client
// const api = {
//   getMyAuditlogs: async () => {
//     // Simulate API call
//     await new Promise(resolve => setTimeout(resolve, 1000));
//     return {
//       data: {
//         success: true,
//         data: [
//           {
//             id: '1',
//             action: 'PAYMENT_CREATED',
//             actor: 'john.doe@example.com',
//             timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
//             metadata: { amount: 1500, currency: 'USD', paymentId: 'pay_123' },
//             ipAddress: '192.168.1.1',
//             environment: 'LIVE'
//           },
//           {
//             id: '2',
//             action: 'API_KEY_CREATED',
//             actor: 'admin@example.com',
//             timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
//             metadata: { keyName: 'Production API Key' },
//             ipAddress: '192.168.1.2',
//             environment: 'LIVE'
//           },
//           {
//             id: '3',
//             action: 'REFUND_PROCESSED',
//             actor: 'support@example.com',
//             timestamp: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
//             metadata: { amount: 500, currency: 'USD', refundId: 'ref_456' },
//             ipAddress: '192.168.1.3',
//             environment: 'LIVE'
//           },
//           {
//             id: '4',
//             action: 'WEBHOOK_UPDATED',
//             actor: 'john.doe@example.com',
//             timestamp: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
//             metadata: { url: 'https://example.com/webhook' },
//             ipAddress: '192.168.1.1',
//             environment: 'TEST'
//           },
//           {
//             id: '5',
//             action: 'USER_LOGIN',
//             actor: 'jane.smith@example.com',
//             timestamp: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
//             metadata: { method: '2FA' },
//             ipAddress: '192.168.1.4',
//             environment: 'LIVE'
//           }
//         ]
//       }
//     };
//   }
// };

// const AuditLogsPage = () => {
//   const [logs, setLogs] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [searchTerm, setSearchTerm] = useState('');
//   const [filterAction, setFilterAction] = useState('all');
//   const [filterEnvironment, setFilterEnvironment] = useState('all');

//   useEffect(() => {
//     fetchLogs();
//   }, []);

//   const fetchLogs = async () => {
//     setLoading(true);
//     try {
//       const response = await api.getMyAuditlogs();
//       setLogs(response.data.data);
//     } catch (error) {
//       console.error('Failed to fetch audit logs:', error);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const formatTimestamp = (timestamp) => {
//     const date = new Date(timestamp);
//     const now = new Date();
//     const diffMs = now - date;
//     const diffMins = Math.floor(diffMs / 60000);
//     const diffHours = Math.floor(diffMs / 3600000);
//     const diffDays = Math.floor(diffMs / 86400000);

//     if (diffMins < 1) return 'Just now';
//     if (diffMins < 60) return `${diffMins}m ago`;
//     if (diffHours < 24) return `${diffHours}h ago`;
//     if (diffDays < 7) return `${diffDays}d ago`;

//     return date.toLocaleDateString('en-US', {
//       month: 'short',
//       day: 'numeric',
//       year: 'numeric',
//       hour: '2-digit',
//       minute: '2-digit'
//     });
//   };

//   const getActionColor = (action) => {
//     if (action.includes('CREATE')) return 'text-green-600 bg-green-50';
//     if (action.includes('DELETE')) return 'text-red-600 bg-red-50';
//     if (action.includes('UPDATE')) return 'text-blue-600 bg-blue-50';
//     if (action.includes('REFUND')) return 'text-orange-600 bg-orange-50';
//     return 'text-gray-600 bg-gray-50';
//   };

//   const filteredLogs = logs.filter(log => {
//     const matchesSearch =
//       log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
//       log.actor.toLowerCase().includes(searchTerm.toLowerCase());
//     const matchesAction = filterAction === 'all' || log.action === filterAction;
//     const matchesEnv = filterEnvironment === 'all' || log.environment === filterEnvironment;
//     return matchesSearch && matchesAction && matchesEnv;
//   });

//   const uniqueActions = [...new Set(logs.map(log => log.action))];

//   const exportLogs = () => {
//     const csv = [
//       ['Timestamp', 'Action', 'Actor', 'Environment', 'IP Address', 'Metadata'],
//       ...filteredLogs.map(log => [
//         log.timestamp,
//         log.action,
//         log.actor,
//         log.environment,
//         log.ipAddress,
//         JSON.stringify(log.metadata)
//       ])
//     ].map(row => row.join(',')).join('\n');

//     const blob = new Blob([csv], { type: 'text/csv' });
//     const url = window.URL.createObjectURL(blob);
//     const a = document.createElement('a');
//     a.href = url;
//     a.download = `audit-logs-${new Date().toISOString()}.csv`;
//     a.click();
//   };

//   return (
//     <div className="min-h-screen bg-gray-50 p-6">
//       <div className="max-w-7xl mx-auto">
//         {/* Header */}
//         <div className="mb-6">
//           <h1 className="text-3xl font-bold text-gray-900 mb-2">Audit Logs</h1>
//           <p className="text-gray-600">Track all activities and changes in your merchant account</p>
//         </div>

//         {/* Filters and Actions */}
//         <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
//           <div className="flex flex-col lg:flex-row gap-4">
//             {/* Search */}
//             <div className="flex-1 relative">
//               <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
//               <input
//                 type="text"
//                 placeholder="Search by action or actor..."
//                 value={searchTerm}
//                 onChange={(e) => setSearchTerm(e.target.value)}
//                 className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
//               />
//             </div>

//             {/* Action Filter */}
//             <div className="relative">
//               <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
//               <select
//                 value={filterAction}
//                 onChange={(e) => setFilterAction(e.target.value)}
//                 className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent appearance-none bg-white"
//               >
//                 <option value="all">All Actions</option>
//                 {uniqueActions.map(action => (
//                   <option key={action} value={action}>{action}</option>
//                 ))}
//               </select>
//             </div>

//             {/* Environment Filter */}
//             <select
//               value={filterEnvironment}
//               onChange={(e) => setFilterEnvironment(e.target.value)}
//               className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
//             >
//               <option value="all">All Environments</option>
//               <option value="LIVE">Live</option>
//               <option value="TEST">Test</option>
//             </select>

//             {/* Action Buttons */}
//             <button
//               onClick={fetchLogs}
//               disabled={loading}
//               className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-2"
//             >
//               <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
//               Refresh
//             </button>

//             <button
//               onClick={exportLogs}
//               className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
//             >
//               <Download className="w-4 h-4" />
//               Export
//             </button>
//           </div>
//         </div>

//         {/* Logs Table */}
//         <div className="bg-white rounded-lg shadow-sm overflow-hidden">
//           {loading ? (
//             <div className="flex items-center justify-center py-12">
//               <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
//             </div>
//           ) : filteredLogs.length === 0 ? (
//             <div className="text-center py-12">
//               <Activity className="w-12 h-12 text-gray-400 mx-auto mb-3" />
//               <p className="text-gray-600">No audit logs found</p>
//             </div>
//           ) : (
//             <div className="overflow-x-auto">
//               <table className="w-full">
//                 <thead className="bg-gray-50 border-b border-gray-200">
//                   <tr>
//                     <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                       Timestamp
//                     </th>
//                     <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                       Action
//                     </th>
//                     <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                       Actor
//                     </th>
//                     <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                       Environment
//                     </th>
//                     <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                       Details
//                     </th>
//                   </tr>
//                 </thead>
//                 <tbody className="divide-y divide-gray-200">
//                   {filteredLogs.map((log) => (
//                     <tr key={log.id} className="hover:bg-gray-50 transition-colors">
//                       <td className="px-6 py-4 whitespace-nowrap">
//                         <div className="flex items-center gap-2 text-sm text-gray-600">
//                           <Clock className="w-4 h-4" />
//                           {formatTimestamp(log.timestamp)}
//                         </div>
//                       </td>
//                       <td className="px-6 py-4 whitespace-nowrap">
//                         <span className={`px-3 py-1 rounded-full text-xs font-medium ${getActionColor(log.action)}`}>
//                           {log.action.replace(/_/g, ' ')}
//                         </span>
//                       </td>
//                       <td className="px-6 py-4 whitespace-nowrap">
//                         <div className="flex items-center gap-2">
//                           <User className="w-4 h-4 text-gray-400" />
//                           <span className="text-sm text-gray-900">{log.actor}</span>
//                         </div>
//                       </td>
//                       <td className="px-6 py-4 whitespace-nowrap">
//                         <span className={`px-2 py-1 rounded text-xs font-medium ${
//                           log.environment === 'LIVE'
//                             ? 'bg-purple-100 text-purple-700'
//                             : 'bg-yellow-100 text-yellow-700'
//                         }`}>
//                           {log.environment}
//                         </span>
//                       </td>
//                       <td className="px-6 py-4">
//                         <details className="cursor-pointer">
//                           <summary className="text-sm text-blue-600 hover:text-blue-800">
//                             View metadata
//                           </summary>
//                           <pre className="mt-2 text-xs bg-gray-50 p-2 rounded overflow-auto max-w-md">
//                             {JSON.stringify(log.metadata, null, 2)}
//                           </pre>
//                           <div className="mt-1 text-xs text-gray-500">
//                             IP: {log.ipAddress}
//                           </div>
//                         </details>
//                       </td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             </div>
//           )}
//         </div>

//         {/* Footer Stats */}
//         <div className="mt-4 text-sm text-gray-600 text-center">
//           Showing {filteredLogs.length} of {logs.length} audit logs
//         </div>
//       </div>
//     </div>
//   );
// };

// export default AuditLogsPage;
