// import { useQuery } from "@tanstack/react-query";
// import {
//   TrendingUp,
//   Shield,
//   CheckCircle,
//   DollarSign,
//   Zap,
//   Scale,
//   ArrowUpRight,
//   AlertTriangle,
//   Trophy,
// } from "lucide-react";
// import api from "../api/client";
// import { formatMoney } from "@/utils/helper";
// import { useMerchant } from "@/context/AuthContext";
// import type { SavingsStats } from "@/types/index.types";

// const SavingsDashboard = ({ timeRange = 30 }) => {
//   const merchant = useMerchant();
//   const { data: stats, isLoading } = useQuery<SavingsStats>({
//     queryKey: ["savings-stats", merchant.id, timeRange],
//     queryFn: () =>
//       api.getSavingsStats({ days: timeRange }).then((res) => res.data.data),
//   });

//   if (isLoading) {
//     return (
//       <div className="bg-linear-to-br from-gray-50 to-emerald-50 rounded-xl border-2 border-gray-200 p-6 shadow-lg animate-pulse">
//         <div className="h-32 bg-gray-100 rounded-lg"></div>
//       </div>
//     );
//   }

//   if (!stats) return null;

//   const currency = merchant.currency || "EUR";
//   const isPositiveImprovement = stats.successRateImprovement > 0;
//   const disputeWinRate = stats.disputeWinRate || 0;
//   const hasDisputes = stats.totalDisputes > 0;

//   return (
//     <div className="rounded-xl border-2 border-green-100 p-6 shadow-xl">
//       {/* Header */}
//       <div className="flex items-center justify-between mb-6">
//         <div className="flex items-center gap-3">
//           <div className="w-14 h-14 bg-linear-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center shadow-lg">
//             <DollarSign className="w-7 h-7 text-white" />
//           </div>
//           <div>
//             <h3 className="text-2xl font-bold text-green-900">
//               EBINUM Savings & Protection
//             </h3>
//             <p className="text-sm text-green-700">
//               Last {timeRange} days • Real-time intelligence
//             </p>
//           </div>
//         </div>

//         <div className="text-right">
//           <div className="text-4xl font-bold text-green-900">
//             {formatMoney(currency, Number(stats.totalSavings))}
//           </div>
//           <div className="text-sm text-green-700 font-medium">
//             Total Saved & Protected
//           </div>
//         </div>
//       </div>

//       {/* Main Stats Grid */}
//       <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
//         {/* Fraud Blocked */}
//         <div className="bg-white rounded-xl p-5 border-2 border-red-200 shadow-md hover:shadow-lg transition-shadow">
//           <div className="flex items-center gap-2 mb-3">
//             <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
//               <Shield className="w-5 h-5 text-red-600" />
//             </div>
//             <span className="text-sm font-semibold text-gray-700">
//               Fraud Blocked
//             </span>
//           </div>
//           <div className="text-3xl font-bold text-gray-900 mb-1">
//             {formatMoney(currency, stats.blockedValue)}
//           </div>
//           <div className="text-xs text-gray-600 flex items-center gap-1">
//             <span className="font-medium text-red-600">
//               {stats.blockedTransactions} transactions
//             </span>
//             <span>blocked</span>
//           </div>
//           <div className="mt-3 pt-3 border-t border-red-100">
//             <div className="text-xs text-gray-500">
//               Chargeback fees saved:{" "}
//               <span className="font-semibold text-red-700">
//                 {formatMoney(
//                   currency,
//                   stats.chargebackMetrics.totalFeesAvoided,
//                 )}
//               </span>
//             </div>
//           </div>
//         </div>

//         {/* Dispute Performance */}
//         <div className="bg-white rounded-xl p-5 border-2 border-purple-200 shadow-md hover:shadow-lg transition-shadow">
//           <div className="flex items-center gap-2 mb-3">
//             <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
//               <Scale className="w-5 h-5 text-purple-600" />
//             </div>
//             <span className="text-sm font-semibold text-gray-700">
//               Dispute Performance
//             </span>
//           </div>
//           <div className="flex items-baseline gap-2 mb-1">
//             <span className="text-3xl font-bold text-purple-600">
//               {disputeWinRate.toFixed(0)}%
//             </span>
//             <span className="text-sm text-gray-500">win rate</span>
//           </div>
//           <div className="text-xs text-gray-600">
//             {hasDisputes ? (
//               <>
//                 {stats.real.chargebackMetrics.disputesWon.count} won •{" "}
//                 {stats.chargebackMetrics.disputesLost.count} lost
//               </>
//             ) : (
//               "No disputes in this period"
//             )}
//           </div>
//           <div className="mt-3 pt-3 border-t border-purple-100">
//             <div className="text-xs text-gray-500">
//               Amount defended:{" "}
//               <span className="font-semibold text-purple-700">
//                 {formatMoney(
//                   currency,
//                   stats.chargebackMetrics.disputesWon.amount,
//                 )}
//               </span>
//             </div>
//           </div>
//         </div>

//         {/* Success Rate */}
//         <div className="bg-white rounded-xl p-5 border-2 border-green-200 shadow-md hover:shadow-lg transition-shadow">
//           <div className="flex items-center gap-2 mb-3">
//             <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
//               <TrendingUp className="w-5 h-5 text-green-600" />
//             </div>
//             <span className="text-sm font-semibold text-gray-700">
//               Success Rate
//             </span>
//           </div>
//           <div className="flex items-baseline gap-2 mb-1">
//             <span className="text-3xl font-bold text-green-600">
//               {stats.yourSuccessRate.toFixed(1)}%
//             </span>
//             {isPositiveImprovement && (
//               <span className="flex items-center text-sm font-semibold text-green-700">
//                 <ArrowUpRight className="w-4 h-4" />
//                 {stats.successRateImprovement.toFixed(1)}%
//               </span>
//             )}
//           </div>
//           <div className="text-xs text-gray-600">
//             vs estimated industry average{stats.estimatedIndustryAverage}%
//           </div>
//           <div className="mt-3 pt-3 border-t border-green-100">
//             <div className="text-xs text-gray-500">
//               <span className="font-medium text-green-700">
//                 {stats.totalTransactions} total
//               </span>{" "}
//               transactions
//             </div>
//           </div>
//         </div>
//       </div>

//       {/* Second Row Stats */}
//       <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
//         {/* AI Optimizations */}
//         <div className="bg-white rounded-xl p-5 border-2 border-blue-200 shadow-md hover:shadow-lg transition-shadow">
//           <div className="flex items-center gap-2 mb-3">
//             <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
//               <Zap className="w-5 h-5 text-blue-600" />
//             </div>
//             <span className="text-sm font-semibold text-gray-700">
//               AI Optimizations
//             </span>
//           </div>
//           <div className="text-2xl font-bold text-blue-600 mb-1">
//             {stats.fastTrackedCount + stats.reviewedApprovedCount}
//           </div>
//           <div className="text-xs text-gray-600">intelligent decisions</div>
//           <div className="mt-3 space-y-1">
//             <div className="text-xs text-gray-500 flex items-center justify-between">
//               <span>Fast-tracked:</span>
//               <span className="font-semibold text-green-700">
//                 {stats.fastTrackedCount}
//               </span>
//             </div>
//             <div className="text-xs text-gray-500 flex items-center justify-between">
//               <span>Reviewed & approved:</span>
//               <span className="font-semibold text-orange-700">
//                 {stats.reviewedApprovedCount}
//               </span>
//             </div>
//           </div>
//         </div>

//         {/* Dispute Breakdown */}
//         <div className="bg-white rounded-xl p-5 border-2 border-amber-200 shadow-md hover:shadow-lg transition-shadow">
//           <div className="flex items-center gap-2 mb-3">
//             <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
//               <AlertTriangle className="w-5 h-5 text-amber-600" />
//             </div>
//             <span className="text-sm font-semibold text-gray-700">
//               Dispute Breakdown
//             </span>
//           </div>
//           <div className="flex justify-between mb-2">
//             <div className="text-center">
//               <div className="text-xl font-bold text-red-600">
//                 {stats.chargebackMetrics.disputesLost.count}
//               </div>
//               <div className="text-xs text-gray-500">Lost</div>
//             </div>
//             <div className="text-center">
//               <div className="text-xl font-bold text-green-600">
//                 {stats.chargebackMetrics.disputesWon.count}
//               </div>
//               <div className="text-xs text-gray-500">Won</div>
//             </div>
//             <div className="text-center">
//               <div className="text-xl font-bold text-gray-600">
//                 {stats.totalDisputes}
//               </div>
//               <div className="text-xs text-gray-500">Total</div>
//             </div>
//           </div>
//           <div className="text-xs text-gray-500 text-center">
//             <span className="font-medium">
//               {formatMoney(
//                 currency,
//                 stats.chargebackMetrics.disputesLost.amount,
//               )}
//             </span>{" "}
//             in dispute losses
//           </div>
//         </div>

//         {/* Recovery & Savings */}
//         <div className="bg-white rounded-xl p-5 border-2 border-emerald-200 shadow-md hover:shadow-lg transition-shadow">
//           <div className="flex items-center gap-2 mb-3">
//             <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center">
//               <Trophy className="w-5 h-5 text-emerald-600" />
//             </div>
//             <span className="text-sm font-semibold text-gray-700">
//               Recovery & Savings
//             </span>
//           </div>
//           <div className="space-y-2">
//             <div className="flex justify-between items-center">
//               <span className="text-sm text-gray-600">Retry recovery:</span>
//               <span className="font-semibold text-emerald-700">
//                 {formatMoney(currency, stats.retryRecovery)}
//               </span>
//             </div>
//             <div className="flex justify-between items-center">
//               <span className="text-sm text-gray-600">Dispute fees saved:</span>
//               <span className="font-semibold text-emerald-700">
//                 {formatMoney(
//                   currency,
//                   stats.chargebackMetrics.totalFeesAvoided,
//                 )}
//               </span>
//             </div>
//             <div className="flex justify-between items-center">
//               <span className="text-sm text-gray-600">Total savings:</span>
//               <span className="font-bold text-lg text-emerald-800">
//                 {formatMoney(currency, stats.totalSavings)}
//               </span>
//             </div>
//           </div>
//         </div>
//       </div>

//       {/* Intelligence Insight Banner */}
//       <div className="bg-white rounded-xl p-4 border-2 border-blue-200 shadow-md mb-4">
//         <div className="flex items-start gap-3">
//           <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center shrink-0">
//             <TrendingUp className="w-5 h-5 text-blue-600" />
//           </div>
//           <div className="flex-1">
//             <div className="text-sm font-semibold text-blue-900 mb-1">
//               EBINUM Protection Summary
//             </div>
//             <div className="text-sm text-gray-700 leading-relaxed">
//               {isPositiveImprovement ? (
//                 <>
//                   Your success rate is{" "}
//                   <span className="font-semibold text-green-700">
//                     {stats.successRateImprovement.toFixed(1)}% higher
//                   </span>{" "}
//                   than industry average. Our AI blocked{" "}
//                   <span className="font-semibold text-red-700">
//                     {stats.blockedTransactions} fraudulent transactions
//                   </span>{" "}
//                   worth {formatMoney(currency, stats.blockedValue)}. You've
//                   successfully defended{" "}
//                   <span className="font-semibold text-purple-700">
//                     {stats.chargebackMetrics.disputesWon.count} disputes
//                   </span>{" "}
//                   and saved{" "}
//                   <span className="font-semibold text-emerald-700">
//                     {formatMoney(
//                       currency,
//                       stats.chargebackMetrics.totalFeesAvoided,
//                     )}
//                   </span>{" "}
//                   in chargeback fees.
//                 </>
//               ) : (
//                 <>
//                   EBINUM blocked{" "}
//                   <span className="font-semibold text-red-700">
//                     {stats.blockedTransactions} suspicious transactions
//                   </span>{" "}
//                   worth {formatMoney(currency, stats.blockedValue)}, protecting
//                   your business from potential chargebacks. With a{" "}
//                   <span className="font-semibold text-purple-700">
//                     {disputeWinRate.toFixed(0)}% dispute win rate
//                   </span>
//                   , you've defended{" "}
//                   <span className="font-semibold text-purple-700">
//                     {stats.chargebackMetrics.disputesWon.count} cases
//                   </span>{" "}
//                   successfully.
//                 </>
//               )}
//             </div>
//           </div>
//         </div>
//       </div>

//       {/* Comparison Badge */}
//       {isPositiveImprovement && (
//         <div className="bg-linear-to-r from-green-500 to-emerald-600 rounded-xl p-4 text-white shadow-lg">
//           <div className="flex items-center justify-between">
//             <div className="flex items-center gap-3">
//               <CheckCircle className="w-6 h-6" />
//               <div>
//                 <div className="font-bold text-lg">
//                   Outperforming Industry Standard
//                 </div>
//                 <div className="text-sm text-green-100">
//                   You're accepting{" "}
//                   <span className="font-semibold">
//                     {stats.successRateImprovement.toFixed(1)}% more
//                   </span>{" "}
//                   legitimate payments while defending{" "}
//                   <span className="font-semibold">
//                     {stats.chargebackMetrics.disputesWon.count} disputes
//                   </span>{" "}
//                   successfully
//                 </div>
//               </div>
//             </div>
//             <div className="text-right">
//               <div className="text-3xl font-bold">
//                 +{stats.successRateImprovement.toFixed(1)}%
//               </div>
//               <div className="text-sm text-green-100">Revenue Impact</div>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// };

// export default SavingsDashboard;

import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp,
  Shield,
  CheckCircle,
  DollarSign,
  Zap,
  Scale,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  Trophy,
} from "lucide-react";
import api from "../api/client";
import { formatMoney } from "@/utils/helper";
import { useMerchant } from "@/context/AuthContext";
import type { SavingsStats } from "@/types/index.types";

// Small inline badge so estimated figures are never mistaken for measured
// platform data. `title` carries the `basis` string from the API as a
// native tooltip — cheap first pass, swap for a proper Tooltip component
// if you want something richer.
const EstimatedBadge = ({ basis }: { basis?: string }) => (
  <span
    title={basis}
    className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-200 cursor-help"
  >
    Estimated
  </span>
);

const SavingsDashboard = ({ timeRange = 30 }) => {
  const merchant = useMerchant();
  const { data: stats, isLoading } = useQuery<SavingsStats>({
    queryKey: ["savings-stats", merchant.id, timeRange],
    queryFn: () =>
      api.getSavingsStats({ days: timeRange }).then((res) => res.data.data),
  });

  if (isLoading) {
    return (
      <div className="bg-linear-to-br from-gray-50 to-emerald-50 rounded-xl border-2 border-gray-200 p-6 shadow-lg animate-pulse">
        <div className="h-32 bg-gray-100 rounded-lg"></div>
      </div>
    );
  }

  if (!stats) return null;

  const { real, estimated } = stats;

  const currency = merchant.currency || "EUR";
  const isPositiveImprovement = estimated.successRateVsBenchmark.delta > 0;
  const totalResolvedDisputes =
    real.merchantWonDisputes.count + real.chargebacks.count;

  const hasResolvedDisputes = totalResolvedDisputes > 0;

  return (
    <div className="rounded-xl border-2 border-green-100 p-6 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 bg-linear-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center shadow-lg">
            <DollarSign className="w-7 h-7 text-white" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-green-900">
              EBINUM Savings & Protection
            </h3>
            <p className="text-sm text-green-700">
              Last {timeRange} days • Real-time intelligence
            </p>
          </div>
        </div>

        <div className="text-right">
          <div className="text-4xl font-bold text-green-900">
            {formatMoney(currency, real.fraudPrevented.value)}
          </div>
          <div className="text-sm text-green-700 font-medium">
            Fraud Prevented (confirmed)
          </div>
        </div>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        {/* Fraud Blocked */}
        <div className="bg-white rounded-xl p-5 border-2 border-red-200 shadow-md hover:shadow-lg transition-shadow">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
              <Shield className="w-5 h-5 text-red-600" />
            </div>
            <span className="text-sm font-semibold text-gray-700">
              Fraud Blocked
            </span>
          </div>
          <div className="text-3xl font-bold text-gray-900 mb-1">
            {formatMoney(currency, real.fraudPrevented.value)}
          </div>
          <div className="text-xs text-gray-600 flex items-center gap-1">
            <span className="font-medium text-red-600">
              {real.fraudPrevented.count} transactions
            </span>
            <span>blocked</span>
          </div>
          <div className="mt-3 pt-3 border-t border-red-100">
            <div className="text-xs text-gray-500 flex items-center gap-1.5">
              <span>
                Chargeback fees avoided:{" "}
                <span className="font-semibold text-red-700">
                  {formatMoney(
                    currency,
                    estimated.chargebackFeesAvoided.amount,
                  )}
                </span>
              </span>
              <EstimatedBadge basis={estimated.chargebackFeesAvoided.basis} />
            </div>
          </div>
        </div>

        {/* Dispute Performance */}
        <div className="bg-white rounded-xl p-5 border-2 border-purple-200 shadow-md hover:shadow-lg transition-shadow">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
              <Scale className="w-5 h-5 text-purple-600" />
            </div>
            <span className="text-sm font-semibold text-gray-700">
              Dispute Performance
            </span>
          </div>
          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-3xl font-bold text-purple-600">
              {real.disputeWinRate.toFixed(0)}%
            </span>
            <span className="text-sm text-gray-500">win rate</span>
          </div>
          <div className="text-xs text-gray-600">
            {hasResolvedDisputes ? (
              <>
                {real.merchantWonDisputes.count} merchant won •{" "}
                {real.chargebacks.count} customer won
              </>
            ) : (
              "No disputes in this period"
            )}
          </div>
          <div className="mt-3 pt-3 border-t border-purple-100">
            <div className="text-xs text-gray-500">
              Amount defended:{" "}
              <span className="font-semibold text-purple-700">
                {formatMoney(currency, real.merchantWonDisputes.amount)}
              </span>
            </div>
          </div>
        </div>

        {/* Success Rate */}
        <div className="bg-white rounded-xl p-5 border-2 border-green-200 shadow-md hover:shadow-lg transition-shadow">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <span className="text-sm font-semibold text-gray-700">
              Success Rate
            </span>
          </div>
          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-3xl font-bold text-green-600">
              {real.transactions.successRate.toFixed(1)}%
            </span>
            <span
              className={`flex items-center text-sm font-semibold ${
                isPositiveImprovement ? "text-green-700" : "text-red-700"
              }`}
            >
              {isPositiveImprovement ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <ArrowDownRight className="w-4 h-4" />
              )}
              {estimated.successRateVsBenchmark.deltaFormatted}
            </span>
          </div>
          <div className="text-xs text-gray-600 flex items-center gap-1.5">
            <span>
              vs benchmark {estimated.successRateVsBenchmark.benchmarkRate}%
            </span>
            <EstimatedBadge basis={estimated.successRateVsBenchmark.basis} />
          </div>
          <div className="mt-3 pt-3 border-t border-green-100">
            <div className="text-xs text-gray-500">
              <span className="font-medium text-green-700">
                {real.transactions.total} total
              </span>{" "}
              transactions
            </div>
          </div>
        </div>
      </div>

      {/* Second Row Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {/* AI Optimizations */}
        <div className="bg-white rounded-xl p-5 border-2 border-blue-200 shadow-md hover:shadow-lg transition-shadow">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Zap className="w-5 h-5 text-blue-600" />
            </div>
            <span className="text-sm font-semibold text-gray-700">
              AI Optimizations
            </span>
          </div>
          <div className="text-2xl font-bold text-blue-600 mb-1">
            {real.riskHandling.blockedCount +
              real.riskHandling.fastTrackedCount +
              real.riskHandling.reviewedApprovedCount}
          </div>
          <div className="text-xs text-gray-600">intelligent decisions</div>
          <div className="mt-3 space-y-1">
            <div className="text-xs text-gray-500 flex justify-between">
              <span>Blocked:</span>
              <span className="font-semibold text-red-700">
                {real.riskHandling.blockedCount}
              </span>
            </div>
            <div className="text-xs text-gray-500 flex items-center justify-between">
              <span>Fast-tracked:</span>
              <span className="font-semibold text-green-700">
                {real.riskHandling.fastTrackedCount}
              </span>
            </div>
            <div className="text-xs text-gray-500 flex items-center justify-between">
              <span>Reviewed & approved:</span>
              <span className="font-semibold text-orange-700">
                {real.riskHandling.reviewedApprovedCount}
              </span>
            </div>
          </div>
        </div>

        {/* Dispute Breakdown */}
        <div className="bg-white rounded-xl p-5 border-2 border-amber-200 shadow-md hover:shadow-lg transition-shadow">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <span className="text-sm font-semibold text-gray-700">
              Dispute Breakdown
            </span>
          </div>
          <div className="flex justify-between mb-2">
            <div className="text-center">
              <div className="text-xl font-bold text-green-600">
                {real.merchantWonDisputes.count}
              </div>
              <div className="text-xs text-gray-500">Merchant Won</div>
            </div>

            <div className="text-center">
              <div className="text-xl font-bold text-red-600">
                {real.chargebacks.count}
              </div>
              <div className="text-xs text-gray-500">Chargebacks</div>
            </div>

            <div className="text-center">
              <div className="text-xl font-bold text-amber-600">
                {real.openDisputes.count}
              </div>
              <div className="text-xs text-gray-500">Open</div>
            </div>

            <div className="text-center">
              <div className="text-xl font-bold text-gray-600">
                {totalResolvedDisputes + real.openDisputes.count}
              </div>
              <div className="text-xs text-gray-500">Total</div>
            </div>
          </div>

          <div className="text-xs text-gray-500 text-center">
            Outstanding amount{" "}
            <span className="font-semibold">
              {formatMoney(currency, real.openDisputes.amount)}
            </span>
          </div>
        </div>

        {/* Recovery & Savings */}
        <div className="bg-white rounded-xl p-5 border-2 border-emerald-200 shadow-md hover:shadow-lg transition-shadow">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center">
              <Trophy className="w-5 h-5 text-emerald-600" />
            </div>
            <span className="text-sm font-semibold text-gray-700">
              Recovery & Savings
            </span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600 flex items-center gap-1.5">
                Retry recovery:{" "}
                <EstimatedBadge basis={estimated.retryRecovery.basis} />
              </span>
              <span className="font-semibold text-emerald-700">
                {formatMoney(currency, estimated.retryRecovery.amount)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600 flex items-center gap-1.5">
                Chargeback fees avoided:{" "}
                <EstimatedBadge basis={estimated.chargebackFeesAvoided.basis} />
              </span>
              <span className="font-semibold text-emerald-700">
                {formatMoney(currency, estimated.chargebackFeesAvoided.amount)}
              </span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-emerald-100">
              <span className="text-sm text-gray-600">Merchant defended::</span>
              <span className="font-bold text-lg text-emerald-800">
                {formatMoney(currency, real.merchantWonDisputes.amount)}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            Fraud prevented, disputes won, and estimated recovery are shown
            separately — they represent different kinds of savings and aren't
            added into one total.
          </p>
        </div>
      </div>

      {/* Intelligence Insight Banner */}
      <div className="bg-white rounded-xl p-4 border-2 border-blue-200 shadow-md mb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-blue-600" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-semibold text-blue-900 mb-1">
              EBINUM Protection Summary
            </div>
            <div className="text-sm text-gray-700 leading-relaxed">
              {isPositiveImprovement ? (
                <>
                  Your success rate is{" "}
                  <span className="font-semibold text-green-700">
                    {estimated.successRateVsBenchmark.delta.toFixed(1)}% higher
                  </span>{" "}
                  than the estimated industry benchmark. Our AI blocked{" "}
                  <span className="font-semibold text-red-700">
                    {real.fraudPrevented.count} fraudulent transactions
                  </span>{" "}
                  worth {formatMoney(currency, real.fraudPrevented.value)}.
                  You've successfully defended{" "}
                  <span className="font-semibold text-purple-700">
                    {real.merchantWonDisputes.count} disputes
                  </span>{" "}
                  worth{" "}
                  <span className="font-semibold text-emerald-700">
                    {formatMoney(currency, real.merchantWonDisputes.amount)}
                  </span>
                  .
                </>
              ) : (
                <>
                  EBINUM blocked{" "}
                  <span className="font-semibold text-red-700">
                    {real.fraudPrevented.count} suspicious transactions
                  </span>{" "}
                  worth {formatMoney(currency, real.fraudPrevented.value)},
                  protecting your business from potential chargebacks. With a{" "}
                  <span className="font-semibold text-purple-700">
                    {real.disputeWinRate.toFixed(0)}% dispute win rate
                  </span>
                  , you've defended{" "}
                  <span className="font-semibold text-purple-700">
                    {real.merchantWonDisputes.count} disputes
                  </span>{" "}
                  successfully.
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Comparison Badge */}
      {isPositiveImprovement && (
        <div className="bg-linear-to-r from-green-500 to-emerald-600 rounded-xl p-4 text-white shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-6 h-6" />
              <div>
                <div className="font-bold text-lg">
                  Outperforming Industry Benchmark
                </div>
                <div className="text-sm text-green-100">
                  You're accepting{" "}
                  <span className="font-semibold">
                    {estimated.successRateVsBenchmark.delta.toFixed(1)}% more
                  </span>{" "}
                  legitimate payments while defending{" "}
                  <span className="font-semibold">
                    {real.merchantWonDisputes.count} disputes
                  </span>{" "}
                  successfully
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold">
                {estimated.successRateVsBenchmark.deltaFormatted}
              </div>
              <div className="text-sm text-green-100">vs. Benchmark</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SavingsDashboard;
