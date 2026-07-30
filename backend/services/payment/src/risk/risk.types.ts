// backend/services/payment/src/risk/risk.types.ts
import { SupportedCountry } from "@shared/domain/country/country.config";
import {
  Currency,
  MerchantTier,
  Prisma,
  RiskLevel,
} from "@shared/generated/prisma";

export type RiskContext = "INTENT" | "TRANSACTION";

export interface RiskSignal {
  factor: string;
  weight: number;
  score: number;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  metadata?: Prisma.JsonObject;
}

export interface RiskInput {
  context: RiskContext;
  paymentIntentId: string;
  paymentActorId?: string;
  amount: number;
  currency: Currency;
  ipAddress?: string;
  country?: SupportedCountry;
  deviceFingerprint?: string;
  userAgent?: string;
  merchantCountry?: SupportedCountry;
  merchantTier?: MerchantTier;
}

export interface RiskResult {
  score: number;
  level: RiskLevel;
  recommendation: "APPROVE" | "REVIEW" | "DECLINE";
  signals: RiskSignal[];
  summary: {
    total_signals: number;
    critical_signals: number;
    high_signals: number;
  };
  rulesTriggered: string[];
}
