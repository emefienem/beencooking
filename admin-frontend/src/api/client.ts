import axios, {
  //   AxiosRequestConfig,
  AxiosError,
  type AxiosInstance,
} from "axios";
import type {
  AdminLoginResponse,
  AdminProfile,
  Merchant,
  SearchTransactionsResponse,
  Verify2FAResponse,
} from "../types/index.types";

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
      }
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

  flagMerchantHighRisk(merchantId: string, reason: string) {
    return this.client.post(`/merchants/${merchantId}/flag-high-risk`, {
      reason,
    });
  }

  // ==================== TRANSACTIONS ====================
  searchTransactions(
    filters: Record<string, any>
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
}

export const api = new AdminApiClient();
