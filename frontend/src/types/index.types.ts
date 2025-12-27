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
  testBalance: number;
  liveBalance: number;
  testCurrency: string;
  liveCurrency: string;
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

  riskScore: RiskScore;

  merchant: {
    businessName: string;
  };
}

export interface RiskScore {
  id: string;
  score: number;
  level: "LOW" | "MEDIUM" | "HIGH" | "BLOCKED";
  rulesTriggered: string[];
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
}

// export interface PaymentIntent {
//   id: string;
//   merchantId: string;
//   amount: number;
//   currency: string;
//   description?: string;
//   environment: "TEST" | "LIVE";
//   status:
//     | "REQUIRES_CONFIRMATION"
//     | "PROCESSING"
//     | "SUCCEEDED"
//     | "FAILED"
//     | "CANCELLED"
//     | "EXPIRED";
//   paymentMethod?: string;
//   expiresAt: string;
//   confirmedAt?: string;
//   capturedAt?: string;
//   createdAt: string;
// }

// export interface Transaction {
//   id: string;
//   paymentIntentId: string;
//   merchantId: string;
//   amount: number;
//   fee: number;
//   netAmount: number;
//   currency: string;
//   environment: "TEST" | "LIVE";
//   status: "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "REFUNDED";
//   paymentMethod: "CARD" | "BANK_TRANSFER" | "WALLET";
//   riskScore?: number;
//   riskLevel?: string;
//   refundedAmount: number;
//   createdAt: string;
//   processedAt?: string;
// }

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

export interface Refund {
  id: string;
  transactionId: string;
  merchantId: string;
  amount: number;
  environment: "TEST" | "LIVE";
  reason: string;
  notes?: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
  processedAt?: string;
  createdAt: string;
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
  status: "PENDING" | "SUCCEEDED" | "FAILED" | "RETRYING";
  attempts: number;
  maxAttempts: number;
  lastAttemptAt?: string;
  nextRetryAt?: string;
  succeededAt?: string;
  errorMessage?: string;
  createdAt: string;
}
