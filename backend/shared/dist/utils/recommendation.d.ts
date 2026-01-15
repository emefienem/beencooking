import { RiskLevel } from "@shared/generated/prisma";
export type RiskRecommendation = "APPROVE" | "REVIEW" | "DECLINE";
/**
 * Build a recommendation based on risk score and level.
 * Merchant-facing guidance.
 */
export declare function buildRecommendation(risk: {
    score: number;
    level: RiskLevel;
    rulesTriggered: string[];
}): RiskRecommendation;
//# sourceMappingURL=recommendation.d.ts.map