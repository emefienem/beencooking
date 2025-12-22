// backend/services/payment/src/risk/risk.types.ts
import { RiskLevel } from "@shared/generated/prisma";

export interface RiskInput {
  paymentIntentId: string;
  paymentActorId?: string;
  amount: number;
  currency: string;
  ipAddress?: string;
  country?: string;
  deviceFingerprint?: string;
}

export interface RiskResult {
  score: number; // 0-100
  level: RiskLevel;
  amountScore: number;
  velocityScore: number;
  deviceScore: number;
  ipScore: number;
  locationScore: number;
  actorHistoryScore: number;
  rulesTriggered: string[];
  recommendation: "approve" | "review" | "decline";
}
