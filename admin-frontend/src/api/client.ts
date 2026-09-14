import axios, {
  //   AxiosRequestConfig,
  AxiosError,
  type AxiosInstance,
} from "axios";
import type {
  AdminDispute,
  AdminLoginResponse,
  AdminProfile,
  EarlyAccessResponse,
  EarlyAccessStats,
  Merchant,
  SearchTransactionsResponse,
  Verify2FAResponse,
} from "../types/index.types";
import type { KYCQueueResponse, KYCSubmissionDetails } from "../types/adminKyc";

class AdminApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: "http://localhost:3006/api/admin",
      timeout: 15_000,
      headers: {
        "Content-Type": "application/json",
      },
    });

    // ==================== REQUEST INTERCEPTOR ====================
    this.client.interceptors.request.use((config) => {
      const token = localStorage.getItem("admin_token");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // ==================== RESPONSE INTERCEPTOR ====================
    this.client.interceptors.response.use(
      (response) => response.data,
      (error: AxiosError<any>) => {
        if (error.response?.status === 401) {
          localStorage.removeItem("admin_token");
          window.location.href = "/admin/login";
        }

        const message =
          (error.response?.data as any)?.error ||
          error.message ||
          "Request failed";

        return Promise.reject(new Error(message));
      },
    );
  }

  // ==================== AUTH ====================
  login(email: string, password: string): Promise<AdminLoginResponse> {
    return this.client.post("/auth/login", { email, password });
  }

  verify2FA(tempToken: string, code: string): Promise<Verify2FAResponse> {
    return this.client.post("/auth/verify-2fa", { tempToken, code });
  }

  getProfile(): Promise<AdminProfile> {
    return this.client.get("/auth/profile");
  }

  async logout() {
    await this.client.post("/auth/logout");
    localStorage.removeItem("admin_token");
  }

  // ==================== SYSTEM ====================
  getSystemHealth() {
    return this.client.get("/system/health");
  }

  getEarlyAccessRequests(
    filters: Record<string, any>,
  ): Promise<EarlyAccessResponse> {
    return this.client.get("/v1/early-access", { params: filters });
  }

  getEarlyAccessStats(): Promise<EarlyAccessStats> {
    return this.client.get("/v1/early-access/stats");
  }

  async exportEarlyAccessRequests(filters: Record<string, any>) {
    try {
      const response = await this.client.get("/v1/early-access/export", {
        params: filters,
        responseType: "blob",
      });

      // Create download link
      const blob = new Blob([response as any], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `early-access-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
      throw error;
    }
  }

  toggleMaintenance(enabled: boolean) {
    return this.client.post("/system/maintenance", { enabled });
  }

  togglePayments(enabled: boolean) {
    return this.client.post("/system/payments", { enabled });
  }

  toggleWebhooks(enabled: boolean) {
    return this.client.post("/system/webhooks", { enabled });
  }

  toggleRiskEngine(enabled: boolean) {
    return this.client.post("/system/risk-engine", { enabled });
  }
  // ==================== MERCHANTS ====================
  searchMerchants(filters: Record<string, any>): Promise<Merchant[]> {
    return this.client.get("/merchants", { params: filters });
  }

  getMerchantProfile(merchantId: string) {
    return this.client.get(`/merchants/${merchantId}/profile`);
  }

  suspendMerchant(merchantId: string, reason: string) {
    return this.client.post(`/merchants/${merchantId}/suspend`, { reason });
  }

  unsuspendMerchant(merchantId: string) {
    return this.client.post(`/merchants/${merchantId}/unsuspend`);
  }

  deactivateMerchant(merchantId: string, reason: string) {
    return this.client.post(`/merchants/${merchantId}/deactivate-owner`, {
      reason,
    });
  }

  reactivateMerchant(merchantId: string) {
    return this.client.post(`/merchants/${merchantId}/reactivate-owner`);
  }

  flagMerchantHighRisk(merchantId: string, reason: string, holdPayouts = true) {
    return this.client.post(`/merchants/${merchantId}/flag-high-risk`, {
      reason,
      holdPayouts,
    });
  }

  unflagMerchantHighRisk(merchantId: string, reason: string) {
    return this.client.post(`/merchants/${merchantId}/unflag-high-risk`, {
      reason,
    });
  }

  async getDisputeQueue(params: {
    status?: "OPEN" | "RESPONSE_SUBMITTED" | "UNDER_REVIEW";
    environment?: "LIVE" | "TEST";
    limit?: number;
    offset?: number;
  }) {
    const response = await this.client.get("/disputes/queue", {
      params,
    });

    return response.data as AdminDispute[];
  }

  async getDisputeDetails(disputeId: string): Promise<AdminDispute> {
    const response = await this.client.get(`/disputes/${disputeId}`);

    return response.data as AdminDispute;
  }

  async startDisputeReview(disputeId: string): Promise<AdminDispute> {
    const response = await this.client.post(
      `/disputes/${disputeId}/start-review`,
    );

    return response.data.data as AdminDispute;
  }

  async resolveDispute(
    disputeId: string,
    outcome: "MERCHANT_WON" | "CUSTOMER_WON",
  ): Promise<AdminDispute> {
    const response = await this.client.post(`/disputes/${disputeId}/resolve`, {
      outcome,
    });

    return response.data.data as AdminDispute;
  }

  getComplianceOverview() {
    return this.client.get("/compliance/overview");
  }
  async getRestrictedMerchants(
    params: { limit?: number; offset?: number } = {},
  ) {
    return this.client.get(
      `/compliance/restricted-merchants?limit=${params.limit ?? 50}&offset=${params.offset ?? 0}`,
    );
  }

  setPayoutHold(merchantId: string, held: boolean, reason?: string) {
    return this.client.post(`/merchants/${merchantId}/payouts/hold`, {
      held,
      reason,
    });
  }

  async getKycQueue(limit = 50, offset = 0) {
    const res = (await this.client.get<KYCQueueResponse>(
      `/kyc/queue?limit=${limit}&offset=${offset}`,
    )) as unknown as KYCQueueResponse;
    return res;
  }

  async getKycSubmissionDetails(
    merchantId: string,
  ): Promise<KYCSubmissionDetails> {
    return (await this.client.get(
      `/kyc/${merchantId}/details`,
    )) as unknown as KYCSubmissionDetails;
  }

  approveKyc(merchantId: string, limitedLive: boolean, reviewNotes?: string) {
    return this.client.post(`/merchants/${merchantId}/kyc/approve`, {
      limitedLive,
      reviewNotes,
    });
  }

  rejectKyc(merchantId: string, reason: string) {
    this.client.post(`/merchants/${merchantId}/kyc/reject`, { reason });
  }

  revokeKyc(merchantId: string, reason: string) {
    return this.client.post(`/merchants/${merchantId}/kyc/revoke`, { reason });
  }

  // ==================== TRANSACTIONS ====================
  searchTransactions(
    filters: Record<string, any>,
  ): Promise<SearchTransactionsResponse> {
    return this.client.get("/transactions", { params: filters });
  }

  getTransactionDetails(transactionId: string) {
    return this.client.get(`/transactions/${transactionId}`);
  }

  markTransactionFraud(transactionId: string, isFraud: boolean) {
    return this.client.post(`/transactions/${transactionId}/mark-fraud`, {
      isFraud,
    });
  }

  // ==================== RISK ENGINE ====================
  getRiskConfig() {
    return this.client.get("/risk/config");
  }

  updateRiskConfig(config: any) {
    return this.client.put("/risk/config/update", config);
  }

  getRiskDistribution() {
    return this.client.get("/risk/distribution");
  }

  getTopRiskSignals() {
    return this.client.get("/risk/top-signals");
  }

  getProviderStatus() {
    return this.client.get("/system/providers");
  }

  toggleProvider(provider: string, enabled: boolean) {
    return this.client.post(`/system/providers/${provider}/toggle`, {
      enabled,
    });
  }
}

export const api = new AdminApiClient();
