import {
  Shield,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Zap,
  Info,
} from "lucide-react";
import type { RiskLevel, Severity } from "@/types/index.types";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";

type Signal = {
  severity: Severity;
  factor: string;
  weight: number;
  score: number;
  description: string;
};

interface RiskAnalysis {
  score: number;
  level: RiskLevel;
  recommendation: "APPROVE" | "REVIEW" | "DECLINE";
  signals: Signal[];
}

interface Props {
  riskAnalysis?: RiskAnalysis;
}

const RiskIntelligenceDashboard = ({ riskAnalysis }: Props) => {
  if (!riskAnalysis) return null;
  const [showAllSignals, setShowAllSignals] = useState(false);
  const { score, level, recommendation, signals } = riskAnalysis;

  const levelColors: any = {
    LOW: {
      bg: "bg-green-50",
      border: "border-green-200",
      text: "text-green-700",
      icon: CheckCircle,
    },
    MEDIUM: {
      bg: "bg-yellow-50",
      border: "border-yellow-200",
      text: "text-yellow-700",
      icon: AlertTriangle,
    },
    HIGH: {
      bg: "bg-orange-50",
      border: "border-orange-200",
      text: "text-orange-700",
      icon: AlertTriangle,
    },
    BLOCKED: {
      bg: "bg-red-50",
      border: "border-red-200",
      text: "text-red-700",
      icon: Shield,
    },
  };

  const colors = levelColors[level] || levelColors.MEDIUM;
  const LevelIcon = colors.icon;

  const recommendationConfig: any = {
    APPROVE: {
      color: "text-green-600",
      bg: "bg-green-100",
      text: "✓ Safe to Process",
      icon: CheckCircle,
    },
    REVIEW: {
      color: "text-yellow-600",
      bg: "bg-yellow-100",
      text: "⚠ Requires Review",
      icon: AlertTriangle,
    },
    DECLINE: {
      color: "text-red-600",
      bg: "bg-red-100",
      text: "✗ Decline Payment",
      icon: Shield,
    },
  };

  const recConfig = recommendationConfig[recommendation];
  const RecIcon = recConfig.icon;

  return (
    <div className="space-y-4">
      {/* Risk Score Card */}
      <div className={`${colors.bg} ${colors.border} border-2 rounded-xl p-6`}>
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 ${colors.bg} rounded-full flex items-center justify-center`}
            >
              <LevelIcon className={`w-6 h-6 ${colors.text}`} />
            </div>
            <div>
              <h3 className={`text-lg font-bold ${colors.text}`}>
                Risk Level: {level}
              </h3>
              <p className="text-sm text-gray-600">Transaction Risk Score</p>
            </div>
          </div>
          <div className="text-right">
            <div className={`text-4xl font-bold ${colors.text}`}>{score}</div>
            <div className="text-sm text-gray-500">/ 100</div>
          </div>
        </div>

        {/* Risk Score Bar */}
        <div className="relative w-full h-3 bg-gray-200 rounded-full overflow-hidden">
          <div
            className={`absolute h-full transition-all duration-500 ${
              level === "LOW"
                ? "bg-green-500"
                : level === "MEDIUM"
                  ? "bg-yellow-500"
                  : level === "HIGH"
                    ? "bg-orange-500"
                    : "bg-red-500"
            }`}
            style={{ width: `${score}%` }}
          />
          <div className="absolute inset-0 flex justify-between px-2 text-xs font-medium text-gray-600">
            <span>0</span>
            <span>30</span>
            <span>60</span>
            <span>80</span>
            <span>100</span>
          </div>
        </div>
      </div>

      {/* Recommendation Card */}
      <div
        className={`${recConfig.bg} border-2 ${recConfig.color} rounded-xl p-4`}
      >
        <div className="flex items-center gap-3">
          <RecIcon className={`w-6 h-6 ${recConfig.color}`} />
          <div>
            <div className={`font-bold ${recConfig.color}`}>
              Recommendation: {recConfig.text}
            </div>
            <div className="text-sm text-gray-600 mt-1">
              {recommendation === "APPROVE" &&
                "This transaction shows normal patterns and low risk indicators."}
              {recommendation === "REVIEW" &&
                "Some risk signals detected. Manual review recommended."}
              {recommendation === "DECLINE" &&
                "High risk detected. Blocking recommended to prevent fraud."}
            </div>
          </div>
        </div>
      </div>

      {/* Top Risk Signals */}
      <div className="bg-white rounded-xl border-2 border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Info className="w-5 h-5 text-blue-600" />
          <h4 className="font-bold text-gray-900">Risk Signals Detected</h4>
          <span className="text-sm text-gray-500">
            ({signals?.length || 0} total)
          </span>
        </div>

        <div className="space-y-3">
          {signals?.slice(0, 5).map((signal: Signal, i: any) => {
            const severityColors: Record<
              Severity,
              {
                bg: string;
                border: string;
                text: string;
                badge: string;
              }
            > = {
              critical: {
                bg: "bg-red-50",
                border: "border-red-300",
                text: "text-red-700",
                badge: "bg-red-100",
              },
              high: {
                bg: "bg-orange-50",
                border: "border-orange-300",
                text: "text-orange-700",
                badge: "bg-orange-100",
              },
              medium: {
                bg: "bg-yellow-50",
                border: "border-yellow-300",
                text: "text-yellow-700",
                badge: "bg-yellow-100",
              },
              low: {
                bg: "bg-green-50",
                border: "border-green-300",
                text: "text-green-700",
                badge: "bg-green-100",
              },
            };

            const sevColors =
              severityColors[signal.severity] || severityColors.medium;

            return (
              <div
                key={i}
                className={`${sevColors.bg} border ${sevColors.border} rounded-lg p-3`}
              >
                <div className="flex items-start justify-between mb-1">
                  <div className="flex items-center gap-2">
                    {signal.severity === "critical" && (
                      <Shield className="w-4 h-4 text-red-600" />
                    )}
                    {signal.severity === "high" && (
                      <AlertTriangle className="w-4 h-4 text-orange-600" />
                    )}
                    {signal.severity === "medium" && (
                      <Info className="w-4 h-4 text-yellow-600" />
                    )}
                    {signal.severity === "low" && (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    )}
                    <span className={`font-semibold ${sevColors.text}`}>
                      {signal.factor.replace(/_/g, " ").toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium ${sevColors.badge} ${sevColors.text}`}
                    >
                      {signal.severity}
                    </span>
                    <span className="text-sm font-bold text-gray-700">
                      {signal.score}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-gray-700">{signal.description}</p>
              </div>
            );
          })}
        </div>

        {signals?.length > 5 && (
          <button
            className="w-full mt-3 text-sm text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
            onClick={() => setShowAllSignals(true)}
          >
            View All {signals.length} Signals →
          </button>
        )}
      </div>

      {/* Trust Badge for Low Risk */}
      {level === "LOW" && score < 30 && (
        <div className="bg-linear-to-r from-green-50 to-emerald-50 border-2 border-green-200 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
              <Zap className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <div className="font-bold text-green-900">
                Silent Approval Applied
              </div>
              <div className="text-sm text-green-700">
                This transaction skipped extra verification due to high trust
                score. Processing time reduced by 85%.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Intelligence Insight */}
      <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <TrendingUp className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
          <div className="text-sm text-blue-900">
            <span className="font-semibold">EBINUM Intelligence: </span>
            {getIntelligenceInsight(signals, level, recommendation)}
          </div>
        </div>
      </div>

      <Dialog open={showAllSignals} onOpenChange={setShowAllSignals}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>All Risk Signals ({signals.length})</DialogTitle>
          </DialogHeader>

          <div className="space-y-3 mt-4">
            {signals.map((signal, i) => {
              const severityColors: Record<
                Severity,
                {
                  bg: string;
                  border: string;
                  text: string;
                  badge: string;
                }
              > = {
                critical: {
                  bg: "bg-red-50",
                  border: "border-red-300",
                  text: "text-red-700",
                  badge: "bg-red-100",
                },
                high: {
                  bg: "bg-orange-50",
                  border: "border-orange-300",
                  text: "text-orange-700",
                  badge: "bg-orange-100",
                },
                medium: {
                  bg: "bg-yellow-50",
                  border: "border-yellow-300",
                  text: "text-yellow-700",
                  badge: "bg-yellow-100",
                },
                low: {
                  bg: "bg-green-50",
                  border: "border-green-300",
                  text: "text-green-700",
                  badge: "bg-green-100",
                },
              };

              const sevColors =
                severityColors[signal.severity] || severityColors.medium;

              return (
                <div
                  key={i}
                  className={`${sevColors.bg} border ${sevColors.border} rounded-lg p-4`}
                >
                  <div className="flex items-start justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold ${sevColors.text}`}>
                        {signal.factor.replace(/_/g, " ").toUpperCase()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${sevColors.badge} ${sevColors.text}`}
                      >
                        {signal.severity}
                      </span>
                      <span className="text-sm font-bold text-gray-700">
                        {signal.score}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-gray-700">{signal.description}</p>

                  <div className="mt-2 text-xs text-gray-500">
                    Weight: {signal.weight}
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// generate contextual intelligence insights
function getIntelligenceInsight(
  signals: Signal[],
  level: RiskLevel,
  recommendation: "APPROVE" | "REVIEW" | "DECLINE",
) {
  if (!signals || signals.length === 0) {
    return "Analyzing transaction patterns...";
  }

  const criticalSignals = signals.filter((s) => s.severity === "critical");
  const highSignals = signals.filter((s) => s.severity === "high");

  if (criticalSignals.length > 0) {
    if (recommendation === "DECLINE") {
      return `Critical risk detected: ${criticalSignals[0].description}. Blocking recommended to prevent potential fraud.`;
    }
    return `Critical signal flagged: ${criticalSignals[0].description}. Other factors kept the overall score in range, so this transaction is marked for ${recommendation === "REVIEW" ? "manual review" : "standard processing"} rather than an automatic block.`;
  }

  if (highSignals.length > 0) {
    return `${highSignals.length} high-risk signal${highSignals.length > 1 ? "s" : ""} detected. Consider requesting additional verification (3DS, phone confirmation).`;
  }

  if (level === "LOW") {
    return "This user has established trust through consistent successful payments. Fast-tracked for optimal experience.";
  }

  return "Transaction patterns within normal range. Standard processing applied.";
}

export default RiskIntelligenceDashboard;
