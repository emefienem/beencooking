// backend/shared/src/utils/recommendation.s.ts
import { RiskLevel } from "@shared/generated/prisma";

export type RiskRecommendation = "APPROVE" | "REVIEW" | "DECLINE";

/**
 * Build a recommendation based on risk score and level.
 * Merchant-facing guidance.
 */
export function buildRecommendation(risk: {
  score: number;
  level: RiskLevel;
  rulesTriggered: string[];
}): RiskRecommendation {
  // Hard rules first
  if (risk.rulesTriggered.includes("SUSPICIOUS_IP")) return "DECLINE";
  if (risk.rulesTriggered.includes("SUSPICIOUS_DEVICE")) return "DECLINE";
  if (risk.rulesTriggered.includes("BLACKLISTED_ACTOR")) return "DECLINE";

  // Level-based rules
  switch (risk.level) {
    case "LOW":
      return "APPROVE";
    case "MEDIUM":
      return "REVIEW";
    case "HIGH":
      return "REVIEW";
    case "BLOCKED":
      return "DECLINE";
    default:
      return "REVIEW";
  }
}
