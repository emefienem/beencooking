// import { useEffect, useState } from "react";
// import { api } from "../api/client";
// import { Ban, CheckCircle, Flag, RefreshCw, X } from "lucide-react";

// export const MerchantDrawer = ({
//   merchantId,
//   isOpen,
//   onClose,
//   onUpdate,
// }: any) => {
//   const [merchant, setMerchant] = useState<any>(null);
//   const [loading, setLoading] = useState(true);
//   const [actionLoading, setActionLoading] = useState(false);
//   const [showSuspendDialog, setShowSuspendDialog] = useState(false);
//   const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);
//   const [showFlagDialog, setShowFlagDialog] = useState(false);
//   const [suspendReason, setSuspendReason] = useState("");
//   const [deactivateReason, setDeactivateReason] = useState("");
//   const [flagReason, setFlagReason] = useState("");
//   const [showUnflagDialog, setShowUnflagDialog] = useState(false);
//   const [unflagReason, setUnflagReason] = useState("");

//   useEffect(() => {
//     if (isOpen && merchantId) {
//       loadMerchantProfile();
//     }
//   }, [isOpen, merchantId]);

//   const loadMerchantProfile = async () => {
//     setLoading(true);
//     try {
//       const data = await api.getMerchantProfile(merchantId);
//       setMerchant(data);
//     } catch (err) {
//       console.error("Failed to load merchant:", err);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleSuspend = async () => {
//     if (!suspendReason.trim()) {
//       alert("Please provide a reason");
//       return;
//     }

//     setActionLoading(true);
//     try {
//       await api.suspendMerchant(merchantId, suspendReason);
//       setShowSuspendDialog(false);
//       setSuspendReason("");
//       await loadMerchantProfile();
//       onUpdate();
//     } catch (err: any) {
//       alert(err.message || "Failed to suspend merchant");
//     } finally {
//       setActionLoading(false);
//     }
//   };

//   const handleUnsuspend = async () => {
//     if (!confirm("Are you sure you want to unsuspend this merchant?")) return;

//     setActionLoading(true);
//     try {
//       await api.unsuspendMerchant(merchantId);
//       await loadMerchantProfile();
//       onUpdate();
//     } catch (err: any) {
//       alert(err.message || "Failed to unsuspend merchant");
//     } finally {
//       setActionLoading(false);
//     }
//   };

//   const handleDeactivate = async () => {
//     if (!deactivateReason.trim()) {
//       alert("Please provide a reason");
//       return;
//     }

//     setActionLoading(true);
//     try {
//       await api.deactivateMerchant(merchantId, deactivateReason);
//       setShowDeactivateDialog(false);
//       setDeactivateReason("");
//       await loadMerchantProfile();
//       onUpdate();
//     } catch (err: any) {
//       alert(err.message || "Failed to suspend merchant");
//     } finally {
//       setActionLoading(false);
//     }
//   };

//   const handleReactivate = async () => {
//     if (!confirm("Are you sure you want to reactivate this merchant?")) return;

//     setActionLoading(true);
//     try {
//       await api.reactivateMerchant(merchantId);
//       await loadMerchantProfile();
//       onUpdate();
//     } catch (err: any) {
//       alert(err.message || "Failed to unsuspend merchant");
//     } finally {
//       setActionLoading(false);
//     }
//   };

//   const handleFlagHighRisk = async () => {
//     if (!flagReason.trim()) {
//       alert("Please provide a reason");
//       return;
//     }

//     setActionLoading(true);
//     try {
//       await api.flagMerchantHighRisk(merchantId, flagReason);
//       setShowFlagDialog(false);
//       setFlagReason("");
//       await loadMerchantProfile();
//       onUpdate();
//     } catch (err: any) {
//       alert(err.message || "Failed to flag merchant");
//     } finally {
//       setActionLoading(false);
//     }
//   };

//   const handleUnflag = async () => {
//     if (!unflagReason.trim()) {
//       alert("Please provide a reason");
//       return;
//     }

//     setActionLoading(true);

//     try {
//       await api.unflagMerchantHighRisk(merchantId, unflagReason);

//       setShowUnflagDialog(false);
//       setUnflagReason("");

//       await loadMerchantProfile();
//       onUpdate();
//     } catch (err: any) {
//       alert(err.message || "Failed to remove high risk flag");
//     } finally {
//       setActionLoading(false);
//     }
//   };

//   if (!isOpen) return null;

//   return (
//     <>
//       {/* Overlay */}
//       <div
//         className="fixed inset-0 bg-black bg-opacity-50 z-40 transition-opacity"
//         onClick={onClose}
//       />

//       {/* Drawer */}
//       <div className="fixed inset-y-0 right-0 w-full max-w-2xl bg-white shadow-2xl z-50 overflow-y-auto">
//         <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
//           <h2 className="text-xl font-bold text-gray-900">Merchant Details</h2>
//           <button
//             onClick={onClose}
//             className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
//           >
//             <X className="w-5 h-5" />
//           </button>
//         </div>

//         {loading ? (
//           <div className="flex justify-center items-center h-64">
//             <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
//           </div>
//         ) : merchant ? (
//           <div className="p-6 space-y-6">
//             {/* Status & Actions */}
//             <div className="bg-gray-50 rounded-xl p-4 space-y-4">
//               <div className="flex items-center justify-between">
//                 <div>
//                   <h3 className="text-lg font-semibold text-gray-900">
//                     {merchant.businessName}
//                   </h3>
//                   <p className="text-sm text-gray-500">{merchant.email}</p>
//                 </div>
//                 <span
//                   className={`px-3 py-1 rounded-full text-xs font-semibold ${
//                     merchant.isSuspended
//                       ? "bg-red-100 text-red-800"
//                       : merchant.isVerified
//                         ? "bg-green-100 text-green-800"
//                         : "bg-yellow-100 text-yellow-800"
//                   }`}
//                 >
//                   {merchant.isSuspended
//                     ? "SUSPENDED"
//                     : merchant.isVerified
//                       ? "ACTIVE"
//                       : "PENDING"}
//                 </span>
//               </div>

//               <div className="flex flex-wrap gap-2">
//                 {merchant.isSuspended ? (
//                   <button
//                     onClick={handleUnsuspend}
//                     disabled={actionLoading}
//                     className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm"
//                   >
//                     <CheckCircle className="w-4 h-4" />
//                     Unsuspend
//                   </button>
//                 ) : (
//                   <button
//                     onClick={() => setShowSuspendDialog(true)}
//                     disabled={actionLoading}
//                     className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm"
//                   >
//                     <Ban className="w-4 h-4" />
//                     Suspend
//                   </button>
//                 )}

//                 {merchant.isActive ? (
//                   <button
//                     onClick={() => setShowDeactivateDialog(true)}
//                     disabled={actionLoading}
//                     className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm cursor-pointer"
//                   >
//                     <Ban className="w-4 h-4" />
//                     Deactivate
//                   </button>
//                 ) : (
//                   <button
//                     onClick={handleReactivate}
//                     disabled={actionLoading}
//                     className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm cursor-pointer"
//                   >
//                     <CheckCircle className="w-4 h-4" />
//                     Activate
//                   </button>
//                 )}

//                 {merchant.tier === "RESTRICTED" ? (
//                   <button
//                     onClick={() => setShowUnflagDialog(true)}
//                     disabled={actionLoading}
//                     className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm"
//                   >
//                     <CheckCircle className="w-4 h-4" />
//                     Remove High Risk Flag
//                   </button>
//                 ) : (
//                   <button
//                     onClick={() => setShowFlagDialog(true)}
//                     disabled={actionLoading}
//                     className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
//                   >
//                     <Flag className="w-4 h-4" />
//                     Flag High Risk
//                   </button>
//                 )}
//               </div>

//               {merchant.isSuspended && merchant.suspendedReason && (
//                 <div className="p-3 bg-red-50 border-l-4 border-red-500 rounded">
//                   <p className="text-sm font-medium text-red-800">
//                     Suspension Reason:
//                   </p>
//                   <p className="text-sm text-red-700 mt-1">
//                     {merchant.suspendedReason}
//                   </p>
//                   <p className="text-xs text-red-600 mt-1">
//                     Suspended on{" "}
//                     {new Date(merchant.suspendedAt).toLocaleString()}
//                   </p>
//                 </div>
//               )}
//             </div>

//             {/* Basic Info */}
//             <div className="bg-white border border-gray-200 rounded-xl p-4">
//               <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
//                 Basic Information
//               </h3>
//               <div className="grid grid-cols-2 gap-4">
//                 <div>
//                   <p className="text-xs text-gray-500">Business Type</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.businessType || "N/A"}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Country</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.businessCountry}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Tier</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.tier}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">KYC Status</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.kycStatus}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Verified</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.isVerified ? "Yes" : "No"}
//                   </p>
//                 </div>
//                 {/* <div>
//                   <p className="text-xs text-gray-500">Live Access</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.limitedLive ? "Limited" : "Full"}
//                   </p>
//                 </div> */}
//                 <div>
//                   <p className="text-xs text-gray-500">Live Access</p>
//                   <p className="text-sm font-medium text-gray-900">
//                     {merchant.mode === "LIVE" && "Full"}
//                     {merchant.mode === "LIMITED" && "Limited"}
//                     {merchant.mode === "TEST" && "Not Enabled"}
//                     {merchant.mode === "SUSPENDED" && "Suspended"}
//                   </p>
//                   <p className="text-xs text-gray-500">
//                     {merchant.modeDescription}
//                   </p>
//                 </div>
//               </div>
//             </div>

//             {/* Balances */}
//             <div className="bg-white border border-gray-200 rounded-xl p-4">
//               <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
//                 Balances
//               </h3>
//               <div className="grid grid-cols-3 gap-4">
//                 <div>
//                   <p className="text-xs text-gray-500">Live Balance</p>
//                   <p className="text-lg font-bold text-green-600">
//                     ${merchant.liveBalance.toFixed(2)}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Test Balance</p>
//                   <p className="text-lg font-bold text-blue-600">
//                     ${merchant.testBalance.toFixed(2)}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Held Balance</p>
//                   <p className="text-lg font-bold text-orange-600">
//                     ${merchant.heldBalance.toFixed(2)}
//                   </p>
//                 </div>
//               </div>
//             </div>

//             {/* Statistics */}
//             <div className="bg-white border border-gray-200 rounded-xl p-4">
//               <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
//                 Statistics
//               </h3>
//               <div className="grid grid-cols-2 gap-4">
//                 <div>
//                   <p className="text-xs text-gray-500">Total Transactions</p>
//                   <p className="text-lg font-bold text-gray-900">
//                     {merchant.stats.totalTransactions.toLocaleString()}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Payment Intents</p>
//                   <p className="text-lg font-bold text-gray-900">
//                     {merchant.stats.totalPaymentIntents.toLocaleString()}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Refunds</p>
//                   <p className="text-lg font-bold text-gray-900">
//                     {merchant.stats.totalRefunds.toLocaleString()}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Disputes</p>
//                   <p className="text-lg font-bold text-gray-900">
//                     {merchant.stats.totalDisputes.toLocaleString()}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">
//                     High Risk Transactions
//                   </p>
//                   <p className="text-lg font-bold text-orange-600">
//                     {merchant.stats.highRiskTransactions.toLocaleString()}
//                   </p>
//                 </div>
//                 <div>
//                   <p className="text-xs text-gray-500">Blocked Transactions</p>
//                   <p className="text-lg font-bold text-red-600">
//                     {merchant.stats.blockedTransactions.toLocaleString()}
//                   </p>
//                 </div>
//               </div>
//             </div>

//             {/* Webhooks */}
//             <div className="bg-white border border-gray-200 rounded-xl p-4">
//               <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
//                 Webhook Configuration
//               </h3>
//               <div className="space-y-2">
//                 <div>
//                   <p className="text-xs text-gray-500">Test Webhook URL</p>
//                   <p className="text-sm font-mono text-gray-900 break-all">
//                     {merchant.webhookUrlTest || "Not configured"}
//                   </p>
//                   <span
//                     className={`inline-block mt-1 px-2 py-0.5 rounded text-xs ${
//                       merchant.webhookVerifiedTest
//                         ? "bg-green-100 text-green-800"
//                         : "bg-gray-100 text-gray-800"
//                     }`}
//                   >
//                     {merchant.webhookVerifiedTest ? "Verified" : "Not verified"}
//                   </span>
//                 </div>
//                 <div className="pt-2 border-t border-gray-200">
//                   <p className="text-xs text-gray-500">Live Webhook URL</p>
//                   <p className="text-sm font-mono text-gray-900 break-all">
//                     {merchant.webhookUrlLive || "Not configured"}
//                   </p>
//                   <span
//                     className={`inline-block mt-1 px-2 py-0.5 rounded text-xs ${
//                       merchant.webhookVerifiedLive
//                         ? "bg-green-100 text-green-800"
//                         : "bg-gray-100 text-gray-800"
//                     }`}
//                   >
//                     {merchant.webhookVerifiedLive ? "Verified" : "Not verified"}
//                   </span>
//                 </div>
//               </div>
//             </div>

//             {/* API Keys */}
//             <div className="bg-white border border-gray-200 rounded-xl p-4">
//               <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
//                 API Keys
//               </h3>
//               <div className="space-y-2">
//                 {merchant.apiKeys && merchant.apiKeys.length > 0 ? (
//                   merchant.apiKeys.map((key: any) => (
//                     <div
//                       key={key.id}
//                       className="flex items-center justify-between p-2 bg-gray-50 rounded"
//                     >
//                       <div>
//                         <p className="text-sm font-medium text-gray-900">
//                           {key.name}
//                         </p>
//                         <p className="text-xs text-gray-500">
//                           {key.environment} • Created{" "}
//                           {new Date(key.createdAt).toLocaleDateString()}
//                         </p>
//                       </div>
//                       <span
//                         className={`px-2 py-1 rounded text-xs font-medium ${
//                           key.isRevoked
//                             ? "bg-red-100 text-red-800"
//                             : "bg-green-100 text-green-800"
//                         }`}
//                       >
//                         {key.isRevoked ? "Revoked" : "Active"}
//                       </span>
//                     </div>
//                   ))
//                 ) : (
//                   <p className="text-sm text-gray-500">No API keys</p>
//                 )}
//               </div>
//             </div>

//             {/* Dates */}
//             <div className="bg-white border border-gray-200 rounded-xl p-4">
//               <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
//                 Timeline
//               </h3>
//               <div className="space-y-2">
//                 <div className="flex justify-between">
//                   <span className="text-sm text-gray-500">Account Created</span>
//                   <span className="text-sm font-medium text-gray-900">
//                     {new Date(merchant.createdAt).toLocaleString()}
//                   </span>
//                 </div>
//                 {merchant.verifiedAt && (
//                   <div className="flex justify-between">
//                     <span className="text-sm text-gray-500">Verified</span>
//                     <span className="text-sm font-medium text-gray-900">
//                       {new Date(merchant.verifiedAt).toLocaleString()}
//                     </span>
//                   </div>
//                 )}
//               </div>
//             </div>
//           </div>
//         ) : null}
//       </div>

//       {/* Suspend Dialog */}
//       {showSuspendDialog && (
//         <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
//           <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
//             <h3 className="text-lg font-bold text-gray-900 mb-4">
//               Suspend Merchant
//             </h3>
//             <p className="text-sm text-gray-600 mb-4">
//               This will immediately prevent the merchant from processing
//               payments. Please provide a reason.
//             </p>
//             <textarea
//               value={suspendReason}
//               onChange={(e) => setSuspendReason(e.target.value)}
//               placeholder="Enter suspension reason..."
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 mb-4"
//               rows={4}
//             />
//             <div className="flex gap-2">
//               <button
//                 onClick={() => {
//                   setShowSuspendDialog(false);
//                   setSuspendReason("");
//                 }}
//                 className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
//               >
//                 Cancel
//               </button>
//               <button
//                 onClick={handleSuspend}
//                 disabled={actionLoading || !suspendReason.trim()}
//                 className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
//               >
//                 {actionLoading ? "Suspending..." : "Suspend"}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Deactivation Dialog */}
//       {showDeactivateDialog && (
//         <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
//           <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
//             <h3 className="text-lg font-bold text-gray-900 mb-4">
//               Deactivate Merchant
//             </h3>
//             <p className="text-sm text-gray-600 mb-4">
//               This will immediately prevent the merchant from accesssing their
//               accounts. Please provide a reason.
//             </p>
//             <textarea
//               value={deactivateReason}
//               onChange={(e) => setDeactivateReason(e.target.value)}
//               placeholder="Enter deactivation reason..."
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 mb-4"
//               rows={4}
//             />
//             <div className="flex gap-2">
//               <button
//                 onClick={() => {
//                   setShowDeactivateDialog(false);
//                   setDeactivateReason("");
//                 }}
//                 className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
//               >
//                 Cancel
//               </button>
//               <button
//                 onClick={handleDeactivate}
//                 disabled={actionLoading || !deactivateReason.trim()}
//                 className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
//               >
//                 {actionLoading ? "Deactivating..." : "Deactivate"}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Flag High Risk Dialog */}
//       {showFlagDialog && (
//         <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
//           <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
//             <h3 className="text-lg font-bold text-gray-900 mb-4">
//               Flag as High Risk
//             </h3>
//             <p className="text-sm text-gray-600 mb-4">
//               This will restrict the merchant's tier and require manual review
//               for transactions. Please provide a reason.
//             </p>
//             <textarea
//               value={flagReason}
//               onChange={(e) => setFlagReason(e.target.value)}
//               placeholder="Enter reason for high risk flag..."
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 mb-4"
//               rows={4}
//             />
//             <div className="flex gap-2">
//               <button
//                 onClick={() => {
//                   setShowFlagDialog(false);
//                   setFlagReason("");
//                 }}
//                 className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
//               >
//                 Cancel
//               </button>
//               <button
//                 onClick={handleFlagHighRisk}
//                 disabled={actionLoading || !flagReason.trim()}
//                 className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
//               >
//                 {actionLoading ? "Flagging..." : "Flag High Risk"}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {showUnflagDialog && (
//         <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
//           <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
//             <h3 className="text-lg font-bold text-gray-900 mb-4">
//               Remove High Risk Flag
//             </h3>
//             <p className="text-sm text-gray-600 mb-4">
//               This will restore the merchant's normal operating tier. Please
//               provide a reason for removing the high-risk designation.
//             </p>
//             <textarea
//               value={unflagReason}
//               onChange={(e) => setUnflagReason(e.target.value)}
//               placeholder="Enter reason for removing the high risk flag..."
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 mb-4"
//               rows={4}
//             />
//             <div className="flex gap-2">
//               <button
//                 onClick={() => {
//                   setShowUnflagDialog(false);
//                   setUnflagReason("");
//                 }}
//                 className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
//               >
//                 Cancel
//               </button>
//               <button
//                 onClick={handleUnflag}
//                 disabled={actionLoading || !unflagReason.trim()}
//                 className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
//               >
//                 {actionLoading ? "Unflagging..." : "Unflag High Risk"}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}
//     </>
//   );
// };

import { useEffect, useState } from "react";
import { api } from "../api/client";
import {
  Ban,
  CheckCircle,
  Flag,
  RefreshCw,
  X,
  ShieldAlert,
  FileText,
  ExternalLink,
} from "lucide-react";

export const MerchantDrawer = ({
  merchantId,
  isOpen,
  onClose,
  onUpdate,
}: any) => {
  const [merchant, setMerchant] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showSuspendDialog, setShowSuspendDialog] = useState(false);
  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);
  const [showFlagDialog, setShowFlagDialog] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [deactivateReason, setDeactivateReason] = useState("");
  const [flagReason, setFlagReason] = useState("");
  const [showUnflagDialog, setShowUnflagDialog] = useState(false);
  const [unflagReason, setUnflagReason] = useState("");
  const [holdPayoutsOnFlag, setHoldPayoutsOnFlag] = useState(true);
  // ==================== KYC ====================
  const [kycDetails, setKycDetails] = useState<any>(null);
  const [kycLoading, setKycLoading] = useState(false);
  const [showRevokeKycDialog, setShowRevokeKycDialog] = useState(false);
  const [revokeKycReason, setRevokeKycReason] = useState("");

  useEffect(() => {
    if (isOpen && merchantId) {
      loadMerchantProfile();
    }
  }, [isOpen, merchantId]);

  const loadMerchantProfile = async () => {
    setLoading(true);
    try {
      const data = await api.getMerchantProfile(merchantId);
      // const data = response.data;
      setMerchant(data);

      const hasSubmission = ["APPROVED", "REJECTED", "REVOKED"].includes(
        data.kycStatus,
      );

      if (hasSubmission) {
        setKycLoading(true);
        try {
          const kyc = await api.getKycSubmissionDetails(merchantId);
          setKycDetails(kyc);
        } catch (err) {
          console.error("Failed to load KYC details:", err);
          setKycDetails(null);
        } finally {
          setKycLoading(false);
        }
      } else {
        setKycDetails(null);
      }
    } catch (err) {
      console.error("Failed to load merchant:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSuspend = async () => {
    if (!suspendReason.trim()) {
      alert("Please provide a reason");
      return;
    }

    setActionLoading(true);
    try {
      await api.suspendMerchant(merchantId, suspendReason);
      setShowSuspendDialog(false);
      setSuspendReason("");
      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to suspend merchant");
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnsuspend = async () => {
    if (!confirm("Are you sure you want to unsuspend this merchant?")) return;

    setActionLoading(true);
    try {
      await api.unsuspendMerchant(merchantId);
      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to unsuspend merchant");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateReason.trim()) {
      alert("Please provide a reason");
      return;
    }

    setActionLoading(true);
    try {
      await api.deactivateMerchant(merchantId, deactivateReason);
      setShowDeactivateDialog(false);
      setDeactivateReason("");
      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to suspend merchant");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReactivate = async () => {
    if (!confirm("Are you sure you want to reactivate this merchant?")) return;

    setActionLoading(true);
    try {
      await api.reactivateMerchant(merchantId);
      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to unsuspend merchant");
    } finally {
      setActionLoading(false);
    }
  };

  const handleFlagHighRisk = async () => {
    if (!flagReason.trim()) {
      alert("Please provide a reason");
      return;
    }

    setActionLoading(true);
    try {
      await api.flagMerchantHighRisk(merchantId, flagReason, holdPayoutsOnFlag);
      setShowFlagDialog(false);
      setFlagReason("");
      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to flag merchant");
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnflag = async () => {
    if (!unflagReason.trim()) {
      alert("Please provide a reason");
      return;
    }

    setActionLoading(true);

    try {
      await api.unflagMerchantHighRisk(merchantId, unflagReason);

      setShowUnflagDialog(false);
      setUnflagReason("");

      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to remove high risk flag");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevokeKyc = async () => {
    if (!revokeKycReason.trim()) {
      alert("Please provide a reason");
      return;
    }

    setActionLoading(true);
    try {
      await api.revokeKyc(merchantId, revokeKycReason);
      setShowRevokeKycDialog(false);
      setRevokeKycReason("");
      await loadMerchantProfile();
      onUpdate();
    } catch (err: any) {
      alert(err.message || "Failed to revoke KYC");
    } finally {
      setActionLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 z-40 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 w-full max-w-2xl bg-white shadow-2xl z-50 overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
          <h2 className="text-xl font-bold text-gray-900">Merchant Details</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
          </div>
        ) : merchant ? (
          <div className="p-6 space-y-6">
            {/* Status & Actions */}
            <div className="bg-gray-50 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    {merchant.businessName}
                  </h3>
                  <p className="text-sm text-gray-500">{merchant.email}</p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    merchant.isSuspended
                      ? "bg-red-100 text-red-800"
                      : merchant.isVerified
                        ? "bg-green-100 text-green-800"
                        : "bg-yellow-100 text-yellow-800"
                  }`}
                >
                  {merchant.isSuspended
                    ? "SUSPENDED"
                    : merchant.isVerified
                      ? "ACTIVE"
                      : "PENDING"}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {merchant.isSuspended ? (
                  <button
                    onClick={handleUnsuspend}
                    disabled={actionLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Unsuspend
                  </button>
                ) : (
                  <button
                    onClick={() => setShowSuspendDialog(true)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm"
                  >
                    <Ban className="w-4 h-4" />
                    Suspend
                  </button>
                )}

                {merchant.isActive ? (
                  <button
                    onClick={() => setShowDeactivateDialog(true)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                    Deactivate
                  </button>
                ) : (
                  <button
                    onClick={handleReactivate}
                    disabled={actionLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Activate
                  </button>
                )}

                {merchant.tier === "RESTRICTED" ? (
                  <button
                    onClick={() => setShowUnflagDialog(true)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Remove High Risk Flag
                  </button>
                ) : (
                  <button
                    onClick={() => setShowFlagDialog(true)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
                  >
                    <Flag className="w-4 h-4" />
                    Flag High Risk
                  </button>
                )}
              </div>

              {merchant.isSuspended && merchant.suspendedReason && (
                <div className="p-3 bg-red-50 border-l-4 border-red-500 rounded">
                  <p className="text-sm font-medium text-red-800">
                    Suspension Reason:
                  </p>
                  <p className="text-sm text-red-700 mt-1">
                    {merchant.suspendedReason}
                  </p>
                  <p className="text-xs text-red-600 mt-1">
                    Suspended on{" "}
                    {new Date(merchant.suspendedAt).toLocaleString()}
                  </p>
                </div>
              )}

              {merchant.tier === "RESTRICTED" && (
                <div className="p-3 bg-orange-50 border-l-4 border-orange-500 rounded space-y-1">
                  <p className="text-sm font-medium text-orange-800">
                    On compliance watchlist
                  </p>
                  {merchant.flaggedReason && (
                    <p className="text-sm text-orange-700">
                      Flagged Reason: {merchant.flaggedReason}
                    </p>
                  )}
                  {merchant.flaggedAt && (
                    <p className="text-xs text-orange-600">
                      Flagged {new Date(merchant.flaggedAt).toLocaleString()}
                      {merchant.flaggedBy && ` by ${merchant.flaggedBy}`}
                    </p>
                  )}
                  {merchant.payoutsHeld && (
                    <p className="text-xs font-medium text-red-700">
                      Payout held
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Basic Info */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
                Basic Information
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500">Business Type</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.businessType || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Country</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.businessCountry}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Tier</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.tier}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">KYC Status</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.kycStatus}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Verified</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.isVerified ? "Yes" : "No"}
                  </p>
                </div>
                {/* <div>
                  <p className="text-xs text-gray-500">Live Access</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.limitedLive ? "Limited" : "Full"}
                  </p>
                </div> */}
                <div>
                  <p className="text-xs text-gray-500">Live Access</p>
                  <p className="text-sm font-medium text-gray-900">
                    {merchant.mode === "LIVE" && "Full"}
                    {merchant.mode === "LIMITED" && "Limited"}
                    {merchant.mode === "TEST" && "Not Enabled"}
                    {merchant.mode === "SUSPENDED" && "Suspended"}
                  </p>
                  <p className="text-xs text-gray-500">
                    {merchant.modeDescription}
                  </p>
                </div>
              </div>
            </div>

            {/* KYC */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-700 uppercase">
                  KYC
                </h3>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    merchant.kycStatus === "APPROVED"
                      ? "bg-green-100 text-green-800"
                      : merchant.kycStatus === "PENDING"
                        ? "bg-yellow-100 text-yellow-800"
                        : merchant.kycStatus === "REJECTED"
                          ? "bg-red-100 text-red-800"
                          : merchant.kycStatus === "REVOKED"
                            ? "bg-red-100 text-red-800"
                            : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {merchant.kycStatus}
                </span>
              </div>

              {merchant.kycStatus === "NOT_STARTED" && (
                <p className="text-sm text-gray-500">
                  Merchant has not started KYC verification.
                </p>
              )}

              {merchant.kycStatus === "PENDING" && (
                <p className="text-sm text-gray-500">
                  Submission is awaiting review in the KYC queue.
                </p>
              )}

              {kycLoading && (
                <div className="flex items-center gap-2 text-sm text-gray-500 py-4">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Loading submission…
                </div>
              )}

              {!kycLoading && kycDetails && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500">Mode</p>
                      <p className="text-sm font-medium text-gray-900">
                        {merchant.mode}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Submitted</p>
                      <p className="text-sm font-medium text-gray-900">
                        {new Date(
                          kycDetails.submission.submittedAt,
                        ).toLocaleDateString()}
                      </p>
                    </div>
                    {kycDetails.submission.reviewedAt && (
                      <>
                        <div>
                          <p className="text-xs text-gray-500">
                            {merchant.kycStatus === "REVOKED"
                              ? "Revoked"
                              : "Reviewed"}
                          </p>
                          <p className="text-sm font-medium text-gray-900">
                            {new Date(
                              kycDetails.submission.reviewedAt,
                            ).toLocaleDateString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">
                            {merchant.kycStatus === "REVOKED"
                              ? "Revoked by"
                              : "Reviewed by"}
                          </p>
                          <p className="text-sm font-medium text-gray-900">
                            {kycDetails.submission.reviewedBy || "—"}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  {kycDetails.submission.reviewNotes && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Review Notes</p>
                      <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">
                        {kycDetails.submission.reviewNotes}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs text-gray-500 mb-2">Documents</p>
                    <div className="space-y-1.5">
                      <DocumentLink
                        label="Identity Document"
                        url={kycDetails.submission.documents.identityDocument}
                      />
                      <DocumentLink
                        label="Proof of Address"
                        url={kycDetails.submission.documents.proofOfAddress}
                      />
                      <DocumentLink
                        label="Business Registration"
                        url={
                          kycDetails.submission.documents
                            .businessRegistrationCertificate
                        }
                      />
                    </div>
                  </div>

                  {merchant.kycStatus === "APPROVED" && (
                    <div className="pt-3 border-t border-gray-200">
                      <div className="flex items-center gap-2 mb-2">
                        <ShieldAlert className="w-4 h-4 text-red-600" />
                        <p className="text-xs font-semibold text-red-700 uppercase">
                          Danger Zone
                        </p>
                      </div>
                      <button
                        onClick={() => setShowRevokeKycDialog(true)}
                        disabled={actionLoading}
                        className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm"
                      >
                        <Ban className="w-4 h-4" />
                        Revoke KYC
                      </button>
                      <p className="text-xs text-gray-500 mt-2">
                        Immediately disables live API keys and pauses webhooks
                        for this merchant.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Balances */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
                Balances
              </h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-gray-500">Live Balance</p>
                  <p className="text-lg font-bold text-green-600">
                    ${merchant.liveBalance.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Test Balance</p>
                  <p className="text-lg font-bold text-blue-600">
                    ${merchant.testBalance.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Held Balance</p>
                  <p className="text-lg font-bold text-orange-600">
                    ${merchant.heldBalance.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            {/* Statistics */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
                Statistics
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500">Total Transactions</p>
                  <p className="text-lg font-bold text-gray-900">
                    {merchant.stats.totalTransactions.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Payment Intents</p>
                  <p className="text-lg font-bold text-gray-900">
                    {merchant.stats.totalPaymentIntents.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Refunds</p>
                  <p className="text-lg font-bold text-gray-900">
                    {merchant.stats.totalRefunds.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Disputes</p>
                  <p className="text-lg font-bold text-gray-900">
                    {merchant.stats.totalDisputes.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">
                    High Risk Transactions
                  </p>
                  <p className="text-lg font-bold text-orange-600">
                    {merchant.stats.highRiskTransactions.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Blocked Transactions</p>
                  <p className="text-lg font-bold text-red-600">
                    {merchant.stats.blockedTransactions.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Webhooks */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
                Webhook Configuration
              </h3>
              <div className="space-y-2">
                <div>
                  <p className="text-xs text-gray-500">Test Webhook URL</p>
                  <p className="text-sm font-mono text-gray-900 break-all">
                    {merchant.webhookUrlTest || "Not configured"}
                  </p>
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 rounded text-xs ${
                      merchant.webhookVerifiedTest
                        ? "bg-green-100 text-green-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {merchant.webhookVerifiedTest ? "Verified" : "Not verified"}
                  </span>
                </div>
                <div className="pt-2 border-t border-gray-200">
                  <p className="text-xs text-gray-500">Live Webhook URL</p>
                  <p className="text-sm font-mono text-gray-900 break-all">
                    {merchant.webhookUrlLive || "Not configured"}
                  </p>
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 rounded text-xs ${
                      merchant.webhookVerifiedLive
                        ? "bg-green-100 text-green-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {merchant.webhookVerifiedLive ? "Verified" : "Not verified"}
                  </span>
                </div>
              </div>
            </div>

            {/* API Keys */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
                API Keys
              </h3>
              <div className="space-y-2">
                {merchant.apiKeys && merchant.apiKeys.length > 0 ? (
                  merchant.apiKeys.map((key: any) => (
                    <div
                      key={key.id}
                      className="flex items-center justify-between p-2 bg-gray-50 rounded"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {key.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {key.environment} • Created{" "}
                          {new Date(key.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${
                          key.isRevoked
                            ? "bg-red-100 text-red-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {key.isRevoked ? "Revoked" : "Active"}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-500">No API keys</p>
                )}
              </div>
            </div>

            {/* Dates */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase">
                Timeline
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-500">Account Created</span>
                  <span className="text-sm font-medium text-gray-900">
                    {new Date(merchant.createdAt).toLocaleString()}
                  </span>
                </div>
                {merchant.verifiedAt && (
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-500">Verified</span>
                    <span className="text-sm font-medium text-gray-900">
                      {new Date(merchant.verifiedAt).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Suspend Dialog */}
      {showSuspendDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Suspend Merchant
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              This will immediately prevent the merchant from processing
              payments. Please provide a reason.
            </p>
            <textarea
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Enter suspension reason..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 mb-4"
              rows={4}
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowSuspendDialog(false);
                  setSuspendReason("");
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSuspend}
                disabled={actionLoading || !suspendReason.trim()}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? "Suspending..." : "Suspend"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deactivation Dialog */}
      {showDeactivateDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Deactivate Merchant
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              This will immediately prevent the merchant from accesssing their
              accounts. Please provide a reason.
            </p>
            <textarea
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              placeholder="Enter deactivation reason..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 mb-4"
              rows={4}
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowDeactivateDialog(false);
                  setDeactivateReason("");
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeactivate}
                disabled={actionLoading || !deactivateReason.trim()}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? "Deactivating..." : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Flag High Risk Dialog */}
      {/* {showFlagDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Flag as High Risk
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              This will restrict the merchant's tier and require manual review
              for transactions. Please provide a reason.
            </p>
            <textarea
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="Enter reason for high risk flag..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 mb-4"
              rows={4}
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowFlagDialog(false);
                  setFlagReason("");
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleFlagHighRisk}
                disabled={actionLoading || !flagReason.trim()}
                className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
              >
                {actionLoading ? "Flagging..." : "Flag High Risk"}
              </button>
            </div>
          </div>
        </div>
      )} */}
      {/* Flag High Risk Dialog */}
      {showFlagDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Flag as High Risk
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              This places the merchant on the compliance watchlist: lower
              transaction limits, lower daily/monthly volume, and enhanced
              scrutiny on every transaction. The merchant can continue
              processing payments under these tighter limits.
            </p>
            <textarea
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="Enter reason for high risk flag..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 mb-3"
              rows={4}
            />
            <label className="flex items-center gap-2 text-sm text-gray-700 mb-4">
              <input
                type="checkbox"
                checked={holdPayoutsOnFlag}
                onChange={(e) => setHoldPayoutsOnFlag(e.target.checked)}
              />
              Hold payouts pending review
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowFlagDialog(false);
                  setFlagReason("");
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleFlagHighRisk}
                disabled={actionLoading || !flagReason.trim()}
                className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
              >
                {actionLoading ? "Flagging..." : "Flag High Risk"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unflag High Risk Dialog */}
      {showUnflagDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Remove High Risk Flag
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              This will restore the merchant's normal operating tier. Please
              provide a reason for removing the high-risk designation.
            </p>
            <textarea
              value={unflagReason}
              onChange={(e) => setUnflagReason(e.target.value)}
              placeholder="Enter reason for removing the high risk flag..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 mb-4"
              rows={4}
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowUnflagDialog(false);
                  setUnflagReason("");
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleUnflag}
                disabled={actionLoading || !unflagReason.trim()}
                className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
              >
                {actionLoading ? "Unflagging..." : "Unflag High Risk"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke KYC Dialog */}
      {showRevokeKycDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Revoke Live Access
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              This immediately disables the merchant's live API keys and pauses
              webhooks. The merchant will need to be re-approved to regain live
              access. Please provide a reason.
            </p>
            <textarea
              value={revokeKycReason}
              onChange={(e) => setRevokeKycReason(e.target.value)}
              placeholder="Enter reason for revoking kyc..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 mb-4"
              rows={4}
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowRevokeKycDialog(false);
                  setRevokeKycReason("");
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleRevokeKyc}
                disabled={actionLoading || !revokeKycReason.trim()}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? "Revoking..." : "Revoke KYC"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const DocumentLink = ({ label, url }: { label: string; url?: string }) => {
  if (!url) {
    return (
      <p className="text-sm text-gray-400 flex items-center gap-2">
        <FileText className="w-4 h-4" />
        {label} — not provided
      </p>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-2"
    >
      <FileText className="w-4 h-4" />
      {label}
      <ExternalLink className="w-3 h-3" />
    </a>
  );
};
