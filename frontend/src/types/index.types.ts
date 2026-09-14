export type Environment = "test" | "live";

export interface User {
  id: string;
  email: string;
  merchant: Merchant;
  role: "ADMIN" | "MERCHANT" | "CUSTOMER";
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

type SubscriptionStatus =
  | "TRIALING"
  | "ACTIVE"
  | "PAUSED"
  | "PAST_DUE"
  | "CANCELLED"
  | "EXPIRED"
  | "INCOMPLETE";

type Currency = "EUR";
type PaymentType = "RECURRING" | "ONE_TIME";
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
  subscription?: {
    id: string;
    amount: number;
    currency: Currency;
    interval: BillingInterval;
    status: SubscriptionStatus;
    nextBillingDate: string | Date;

    trialStartDate?: string | Date | null;
    trialEndDate?: string | Date | null;

    plan?: {
      id: string;
      name: string;
      description?: string | null;
      amount: number;
      currency: Currency;
      interval: BillingInterval;
      setupFee?: number | null;
      trialPeriodDays?: number | null;
      features: string[];
    } | null;
  } | null;
  paymentType: PaymentType;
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

export interface PaymentEvent {
  id: string;
  type: string;
  source: string;
  status: string | null;
  message: string | null;
  provider: string | null;
  providerRequestId: string | null;
  metadata: Record<string, any> | null;
  occurredAt: string;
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
  status:
    | "OPEN"
    | "RESPONSE_SUBMITTED"
    | "UNDER_REVIEW"
    | "MERCHANT_WON"
    | "CUSTOMER_WON";
  merchantResponse?: string | null;
  evidenceIds: string[];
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
  // ==================== REAL METRICS ====================
  real: {
    fraudPrevented: {
      count: number;
      value: number;
      description: string;
    };

    merchantWonDisputes: {
      count: number;
      amount: number;
      description: string;
    };

    chargebacks: {
      count: number;
      amount: number;
      description: string;
    };

    openDisputes: {
      count: number;
      amount: number;
      description: string;
    };

    transactions: {
      total: number;
      successful: number;
      successRate: number;
      failureRate: number;
    };

    riskHandling: {
      blockedCount: number;
      fastTrackedCount: number; // low risk, auto-approved
      reviewedApprovedCount: number; // higher risk, approved after review
    };

    disputeWinRate: number;
  };

  // ==================== ESTIMATED METRICS ====================
  estimated: {
    chargebackFeesAvoided: {
      amount: number;
      basis: string; // human-readable explanation of the assumption
    };
    retryRecovery: {
      amount: number;
      basis: string;
    };
    successRateVsBenchmark: {
      yourRate: number;
      benchmarkRate: number;
      delta: number;
      deltaFormatted: string;
      basis: string;
    };
  };
}

export interface SavingsDashboardProps {
  merchant: any;
  timeRange?: number;
}

export type SubscriptionPlanStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

export type BillingInterval = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export type PaymentMethod = "CARD" | "BANK_TRANSFER" | "BANK_ACCOUNT";

export type SubscriptionPlan = {
  id: string;
  merchantId: string;

  name: string;
  description?: string | null;

  amount: number;
  currency: string;

  interval: BillingInterval;

  trialPeriodDays?: number | null;

  setupFee?: number;

  features: string[];

  metadata?: Record<string, any> | null;

  status: SubscriptionPlanStatus;

  environment?: Environment;

  createdAt: string;
  updatedAt: string;

  _count?: {
    subscriptions: number;
  };
};

export type CustomerSubscriptionStatus =
  | "TRIALING"
  | "INCOMPLETE"
  | "ACTIVE"
  | "PAUSED"
  | "PAST_DUE"
  | "CANCELLED";

export type CustomerSubscription = {
  id: string;
  planId: string;
  merchantId: string;
  paymentActorId?: string | null;
  customerRef?: string | null;
  amount: number | string;
  currency: string;
  interval: BillingInterval;
  environment: Environment;
  status: CustomerSubscriptionStatus;
  billingAnchor?: string | null;
  nextBillingDate: string;
  trialStartDate?: string | null;
  trialEndDate?: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt?: string | null;
  endedAt?: string | null;
  pausedAt?: string | null;
  pausedReason?: string | null;
  pauseResumesAt?: string | null;
  failedPaymentCount?: number;
  maxRetries?: number;
  nextRetryAt?: string | null;
  lastRetryAt?: string | null;
};

export type SubscriptionInvoiceStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "VOID"
  | "CANCELLED";

export type SubscriptionInvoice = {
  id: string;
  merchantId: string;
  subscriptionId: string;
  invoiceNumber: string;
  amount: number | string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  status: SubscriptionInvoiceStatus;
  paidAt?: string | null;
  paymentIntentId?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
};

export type SubscriptionPaymentIntent = {
  id: string;
  merchantId: string;
  amount: number | string;
  currency: string;
  status: string;
  paymentType: string;
  subscriptionId?: string | null;
  isInitialSubscriptionPayment?: boolean;
  metadata?: Record<string, any> | null;
  clientSecret?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type PrepareSubscriptionResponse = {
  subscription: CustomerSubscription;
  invoice: SubscriptionInvoice;
  paymentIntent: SubscriptionPaymentIntent | null;
  requiresPayment: boolean;
  trial: boolean;
  trialEndDate: string | null;
};

export type CreateSubscriptionPlanData = {
  name: string;
  description?: string;
  amount: number;
  currency: string;
  interval: BillingInterval;
  trialPeriodDays?: number;
  setupFee?: number;
  features?: string[];
  metadata?: Record<string, any>;
};

export type UpdateSubscriptionPlanData = {
  name?: string;
  description?: string;
  amount?: number;
  interval?: BillingInterval;
  trialPeriodDays?: number;
  status?: SubscriptionPlanStatus;
  features?: string[];
};

export type PrepareSubscriptionData = {
  customerEmail: string;
  paymentMethod: PaymentMethod;
  paymentDetails: {
    cardToken?: string;
    cardLast4?: string;
    cardBrand?: string;
    bankAccountHash?: string;
    stripePaymentMethodId?: string;
  };
  ipAddress?: string;
  userAgent?: string;
  deviceFingerprint?: string;
};

export type PayoutStatus =
  | "PENDING"
  | "TRANSFER_PROCESSING"
  | "TRANSFERRED"
  | "PAYOUT_PROCESSING"
  | "SUCCEEDED"
  | "FAILED";

export interface Payout {
  id: string;
  amount: string;
  currency: string;
  status: PayoutStatus;
  failureReason: string | null;
  initiatedAt: string;
  completedAt: string | null;
}

export interface Product {
  id: string;
  merchantId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
  prices: Price[];
}

export interface Price {
  id: string;
  productId: string;
  type: "ONE_TIME" | "RECURRING";
  amount: number;
  currency: string;
  interval?: string | null;
  trialPeriodDays?: number | null;
  setupFee?: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductData {
  name: string;
  description?: string;
  imageUrl?: string;
}

export interface UpdateProductData {
  name?: string;
  description?: string;
  imageUrl?: string;
}

export interface CreatePriceData {
  type: "ONE_TIME" | "RECURRING";
  amount: number;
  currency?: string;
  interval?: string;
  trialPeriodDays?: number;
  setupFee?: number;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  environment: "TEST" | "LIVE" | null;
  metadata: Record<string, any> | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}
