export interface AdminLoginResponse {
  requiresTwoFactor: boolean;
  tempToken: string;
  sessionToken: string;
}

export interface AdminProfile {
  id: string;
  email: string;
  role: string;
  permissions: Record<string, boolean>;
}

export interface Verify2FAResponse {
  sessionToken: string;
}

export interface Merchant {
  id: string;
  businessName: string;
  businessCountry?: string;
  email: string;
  tier: string;
  kycStatus: string;
  isVerified: boolean;
  isSuspended: boolean;
  suspendedReason?: string;
  liveBalance?: number;
  testBalance?: number;
  paymentIntentCount?: number;
  transactionCount: number;
  createdAt: string;
}

export interface Transaction {
  id: string;
  merchantName: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "BLOCKED";
  status: "SUCCEEDED" | "FAILED" | "PENDING";
  createdAt: string;
}

export interface SearchTransactionsResponse {
  transactions: Transaction[];
  total: number;
  limit: number;
  offset: number;
}

export interface EarlyAccessRequest {
  id: string;
  email: string;
  role: string;
  country: string;
  message?: string | null;
  createdAt: string;
}

export interface EarlyAccessStats {
  total: number;
  last7Days: number;
  last30Days: number;
  byRole: { role: string; count: number }[];
  byCountry: { country: string; count: number }[];
}

export interface EarlyAccessResponse {
  requests: EarlyAccessRequest[];
  total: number;
  limit: number;
  offset: number;
}
