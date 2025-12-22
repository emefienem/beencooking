// backend/services/payment/src/types/payment.types.ts
import {
  MerchantTier,
  PaymentMethod,
  RiskLevel,
  TransactionStatus,
} from "../../../../shared/src/generated/prisma";
import { Decimal } from "../../../../shared/src/generated/prisma/runtime/library";

export interface TierLimit {
  maxAmount: Decimal;
}

export interface CreatePaymentIntentInput {
  merchantId: string;
  // userId: string;
  amount: number;
  currency: string;
  description?: string;
  // customerId?: string;
  metadata?: Record<string, string>;
  ipAddress?: string;
  deviceFingerprint?: string;
  bankAccountNumber?: string;
  senderName?: string;
  userAgent?: string;
  // Optional merchant reference
  merchantCustomerRef?: string;
}

export interface ConfirmPaymentInput {
  paymentIntentId: string;
  paymentMethod: PaymentMethod;
  cardLast4?: string;
  cardBrand?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface RefundPaymentInput {
  transactionId: string;
  amount?: number;
  reason: string;
  notes?: string;
}

export interface CreateDisputeInput {
  transactionId: string;
  amount?: number;
  reason: string;
}

export interface Dispute {
  id: string;
  transactionId: string;
  merchantId: string;
  amount: number;
  reason: string;
  environment: "TEST" | "LIVE";
  status: "OPEN" | "WON" | "LOST";
  createdAt: Date;
  resolvedAt?: Date | null;
  transaction?: {
    id: string;
    amount: number;
    refundedAmount: number;
    status: string;
  };
  merchant?: {
    id: string;
    userId: string;
    // add balance fields if needed (idk yet)
  };
}

export interface PaymentIntentWithMerchant {
  id: string;
  merchant_id: string;
  customer_id: string | null;
  amount: Decimal;
  currency: string;
  status: TransactionStatus;
  expires_at: Date;
  risk_score?: number;
  risk_level: RiskLevel | null;
  merchant_balance?: Decimal;
  merchant_verified: boolean;
  merchant_tier: MerchantTier;
}

export interface TransactionDailyStats {
  date: Date;
  transaction_count: number;
  total_amount: Decimal;
  net_amount: Decimal;
  avg_risk_score: number | null;
}
