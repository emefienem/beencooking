export type Environment = "test" | "live";

export interface User {
  id: string;
  email: string;
  merchant: Merchant;
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string;
}

export interface Merchant {
  id: string;
  email: string;
  businessName: string;
  businessEmail?: string;
  businessPhone?: string;
  balance: number;
  // testBalance: number;
  // liveBalance: number;
  currency: string;
  // testCurrency: string;
  // liveCurrency: string;
  kycStatus: "NOT_STARTED" | "PENDING" | "APPROVED" | "REJECTED";
  isVerified: boolean;
  isSuspended: boolean;
  tier: "NEW" | "VERIFIED" | "ENTERPRISE" | "RESTRICTED";
  limitedLive: boolean;
  canUseLive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentIntent {
  paymentIntentId: string;
  merchantId: string;
  amount: number;
  currency: string;
  description: string;
  status:
    | "REQUIRES_CONFIRMATION"
    | "PROCESSING"
    | "SUCCEEDED"
    | "FAILED"
    | "CANCELLED"
    | "EXPIRED";
  environment: "TEST" | "LIVE";
  expiresAt: string;
  createdAt: string;

  riskScore: number;

  merchant: {
    businessName: string;
  };
  riskAnalysis: {
    score: number;
    level: RiskLevel;
  };

  processingStartedAt?: Date;
}

export type PaymentFailureCode =
  | "insufficient_funds"
  | "card_declined"
  | "invalid_card"
  | "expired_card"
  | "fraud_suspected"
  | "risk_blocked"
  | "gateway_error"
  | "network_error";

export interface RiskSignal {
  factor: string;
  score: number;
  weight: number;
  severity: "low" | "medium" | "high" | "critical";

  // explanation: string;
  // metadata?: Record<string, unknown> | null;
}

export interface Transaction {
  id: string;
  amount: number;
  currency: string;
  refundedAmount?: number;
  status: "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "REFUNDED";
  paymentMethod: "CARD" | "BANK_TRANSFER" | "WALLET";
  environment: "TEST" | "LIVE";
  createdAt: string;
  processedAt?: string;
  riskScore: number;
  riskLevel: RiskLevel;
  cardBrand?: string;
  cardLast4?: string;
  riskAnalysis?: RiskAnalyticsBucket;
}

export interface RiskAnalyticsBucket {
  count: number;
  avgScore: number;
  score: number;
  level: RiskLevel;
  signals: RiskSignal[];
}
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "BLOCKED";
export type Severity = "critical" | "high" | "medium" | "low";

export interface Analytics {
  summary: {
    totalRevenue: number;
    totalFees: number;
    netRevenue: number;
    transactionCount: number;
    avgTransactionAmount: number;
  };
  daily: Array<{
    date: string;
    count: number;
    revenue: number;
    netRevenue: number;
    avgRisk: number;
  }>;
}

export type RefundStatus = "SUCCEEDED" | "PENDING" | "FAILED";

export interface Refund {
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

export interface RefundListResponse {
  refunds: Refund[];
  total: number;
  limit: number;
  offset: number;
}

export interface Dispute {
  id: string;
  transactionId: string;
  merchantId: string;
  amount?: number;
  environment: "TEST" | "LIVE";
  reason: string;
  status: "OPEN" | "WON" | "LOST";
  createdAt: string;
  resolvedAt?: string;
  evidence?: string[];
  notes?: string;
}

export interface ApiKeyInfo {
  keys: ApiKey[];
  environment: "test" | "live";
  capabilities: {
    simulation: boolean;
    livePayments: boolean;
  };
}

export interface ApiKey {
  id: string;
  name: string;
  environment: "TEST" | "LIVE";
  createdBy: string;
  isRevoked: boolean;

  lastUsedAt?: string;
  createdAt: string;
}

export interface WebhookDelivery {
  id: string;
  event: string;
  status: WebhookStatus;
  attempts: number;
  maxAttempts: number;
  lastAttemptAt: string;
  nextRetryAt?: string;
  succeededAt?: string;
  errorMessage?: string;
  payload: any;
  response?: any;
  statusCode?: number;
  createdAt: string;
}

export type WebhookStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "RETRYING";

export interface SavingsStats {
  // chargeback/dispute statistics
  disputesPrevented: {
    count: number;
    value: number;
    description: string;
  };

  chargebackMetrics: {
    disputesLost: {
      count: number;
      amount: number;
      feesSaved: number;
    };
    disputesWon: {
      count: number;
      amount: number;
      description: string;
    };
    totalFeesAvoided: number;
  };
  blockedTransactions: number;
  blockedValue: number;
  fraudPreventionValue: number;
  successRateImprovement: number;
  vsIndustryAverage: string;
  industryAverage: number;
  yourSuccessRate: number;
  retryRecovery: number;
  fastTrackedCount: number;
  reviewedApprovedCount: number;
  totalSavings: number;
  totalTransactions: number;
  successfulTransactions: number;
  failureRate: string;
  totalDisputes: number;
  disputeWinRate: number;
}

export interface SavingsDashboardProps {
  merchant: any;
  timeRange?: number;
}
