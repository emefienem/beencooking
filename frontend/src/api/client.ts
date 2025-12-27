import type { AxiosInstance, AxiosRequestConfig } from "axios";
import axios from "axios";
import type {
  Analytics,
  ApiKeyInfo,
  PaymentIntent,
  Transaction,
  User,
  Merchant,
  Dispute,
  WebhookDelivery,
} from "../types/index.types";

// Service URLs
const AUTH_URL = "http://localhost:3001/api/auth";
const PAYMENT_URL = "http://localhost:3002/api/payments";
const WEBHOOK_URL = "http://localhost:3003/api";
const MERCHANT_URL = "http://localhost:3004/api/merchant";
const ANALYTICS_URL = "http://localhost:3005/api/analytics";

type Environment = "test" | "live";

interface FailedRequest {
  resolve: (token: string) => void;
  reject: (error: any) => void;
}

class ApiClient {
  private axiosInstance: AxiosInstance;
  private currentEnvironment: Environment;
  private merchant: Merchant | null = null;

  private isRefreshing = false;
  private failedQueue: FailedRequest[] = [];

  constructor() {
    // Load environment from localStorage or default to test
    this.currentEnvironment =
      (localStorage.getItem("environment") as Environment) || "test";

    this.axiosInstance = axios.create({
      headers: { "Content-Type": "application/json" },
    });

    // ================= REQUEST INTERCEPTOR =================
    this.axiosInstance.interceptors.request.use((config) => {
      const token = localStorage.getItem("access_token");
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // ================= RESPONSE INTERCEPTOR =================
    // this.axiosInstance.interceptors.response.use(
    //   (response) => response,
    //   (error) => {
    //     if (error.response?.status === 401) {
    //       localStorage.removeItem("access_token");
    //       localStorage.removeItem("environment");
    //       // Redirect to login
    //       window.location.href = "/login";
    //     }
    //     return Promise.reject(error.response?.data || error);
    //   }
    // );
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => this.handleAuthError(error)
    );
  }

  // ================= TOKEN REFRESH CORE =================

  private processQueue(error: any, token: string | null) {
    this.failedQueue.forEach((p) => {
      if (error) p.reject(error);
      else p.resolve(token!);
    });
    this.failedQueue = [];
  }

  private async handleAuthError(error: any) {
    const originalRequest: AxiosRequestConfig & { _retry?: boolean } =
      error.config;

    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    if (this.isRefreshing) {
      return new Promise((resolve, reject) => {
        this.failedQueue.push({
          resolve: (token: string) => {
            originalRequest.headers!.Authorization = `Bearer ${token}`;
            resolve(this.axiosInstance(originalRequest));
          },
          reject,
        });
      });
    }

    this.isRefreshing = true;

    try {
      const refreshToken = localStorage.getItem("refresh_token");
      if (!refreshToken) throw new Error("No refresh token");

      const response = await axios.post(`${AUTH_URL}/refresh`, {
        refreshToken,
      });

      const { accessToken, refreshToken: newRefreshToken } = response.data.data;

      localStorage.setItem("access_token", accessToken);
      localStorage.setItem("refresh_token", newRefreshToken);

      this.processQueue(null, accessToken);

      originalRequest.headers!.Authorization = `Bearer ${accessToken}`;
      return this.axiosInstance(originalRequest);
    } catch (err) {
      this.processQueue(err, null);
      this.forceLogout();
      return Promise.reject(err);
    } finally {
      this.isRefreshing = false;
    }
  }

  private forceLogout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("environment");
    this.merchant = null;
    window.location.href = "/login";
  }
  // ================= ENVIRONMENT MANAGEMENT =================

  /**
   * Get current environment
   */
  getEnvironment(): Environment {
    return this.currentEnvironment;
  }

  /**
   * Get environment prefix for API routes
   */
  private getEnvPrefix(): string {
    return `/v1/${this.currentEnvironment}`;
  }

  /**
   * Switch environment with validation
   */
  async setEnvironment(env: Environment): Promise<void> {
    // Validate live mode access
    if (env === "live") {
      if (!this.merchant) {
        // Fetch merchant data if not loaded
        await this.getMerchant();
      }

      if (!this.merchant?.canUseLive) {
        throw new Error(
          "Cannot switch to live mode. Please complete KYC verification first."
        );
      }
    }

    this.currentEnvironment = env;
    localStorage.setItem("environment", env);
  }

  /**
   * Check if can use live mode
   */
  canUseLiveMode(): boolean {
    return this.merchant?.canUseLive || false;
  }

  // ================= AUTH =================

  login = async (email: string, password: string) => {
    const response = await this.axiosInstance.post<{
      data: { accessToken: string; user: User };
    }>(`${AUTH_URL}/login`, { email, password });

    if (response.data.data.accessToken) {
      localStorage.setItem("access_token", response.data.data.accessToken);
    }

    return response;
  };

  register = async (data: {
    email: string;
    password: string;
    role: string;
    businessName: string;
  }) => {
    return this.axiosInstance.post(`${AUTH_URL}/register`, data);
  };

  logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("environment");
    this.merchant = null;
    window.location.href = "/login";
  };

  // ================= MERCHANT =================

  getMerchant = async (): Promise<Merchant> => {
    const response = await this.axiosInstance.get(
      `${MERCHANT_URL}${this.getEnvPrefix()}/me`
    );

    this.merchant = response.data;

    if (!this.merchant) throw new Error("Merchant not found");

    // Auto-switch to test if live not available and currently in live
    if (this.currentEnvironment === "live" && !this.merchant.canUseLive) {
      this.currentEnvironment = "test";
      localStorage.setItem("environment", "test");
    }

    return this.merchant;
  };

  updateMerchant = async (data: any) => {
    return this.axiosInstance.patch(
      `${MERCHANT_URL}${this.getEnvPrefix()}/update`,
      data
    );
  };

  refreshMerchantTier = async () => {
    return this.axiosInstance.post(
      `${MERCHANT_URL}${this.getEnvPrefix()}/tier/refresh`
    );
  };

  // ================= API KEYS =================

  createApiKey = async (data: {
    name: string;
    environment: "TEST" | "LIVE";
  }) => {
    return this.axiosInstance.post(
      `${MERCHANT_URL}${this.getEnvPrefix()}/api-keys`,
      data
    );
  };

  getApiKeys = async (): Promise<ApiKeyInfo> => {
    const response = await this.axiosInstance.get<ApiKeyInfo>(
      `${MERCHANT_URL}${this.getEnvPrefix()}/api-keys`
    );
    return response.data;
  };

  revokeApiKey = async (keyId: string) => {
    return this.axiosInstance.post(
      `${MERCHANT_URL}${this.getEnvPrefix()}/api-keys/${keyId}/revoke`
    );
  };

  // ================= PAYMENTS =================

  createPaymentIntent = async (data: {
    amount: number;
    currency: string;
    description?: string;
    merchantCustomerRef?: string;
    metadata?: any;
  }) => {
    return this.axiosInstance.post<{ data: PaymentIntent }>(
      `${PAYMENT_URL}${this.getEnvPrefix()}/create-intent`,
      data
    );
  };

  getPaymentIntent = async (id: string) => {
    return this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/intents/${id}`
    );
  };

  confirmPaymentIntent = async (id: string) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/confirm-intent/${id}`
    );
  };

  cancelPaymentIntent = async (id: string) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/cancel-intent/${id}`
    );
  };

  processPayment = async (
    id: string,
    data: {
      paymentMethod: "CARD" | "BANK_TRANSFER" | "WALLET";
      cardLast4?: string;
      cardBrand?: string;
      senderBankName?: string;
      senderAccountLast4?: string;
    }
  ) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/process-payment/${id}`,
      data
    );
  };

  // ================= REFUNDS =================

  createRefund = async (data: {
    transactionId: string;
    amount?: number;
    reason: string;
    notes?: string;
  }) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/refund`,
      data
    );
  };

  getRefunds = async (params: {
    status?: string;
    transactionId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) => {
    const res = await this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/get-refunds`,
      { params }
    );

    return res.data;
  };

  getRefundById = async (id: string) => {
    const res = await this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/get-refund/${id}`
    );

    return res.data;
  };

  // ================= DISPUTES =================

  createDispute = async (data: {
    transactionId: string;
    amount?: number;
    reason: string;
  }) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/disputes/create`,
      data
    );
  };

  resolveDispute = async (disputeId: string, outcome: "WON" | "LOST") => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/disputes/${disputeId}/resolve`,
      { outcome }
    );
  };

  getDisputes = async (
    status: "OPEN" | "WON" | "LOST" | "ALL" = "ALL"
  ): Promise<Dispute[]> => {
    const params = status === "ALL" ? {} : { status };
    const response = await this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/disputes`,
      {
        params,
      }
    );

    return response.data.data;
  };

  // ================= ANALYTICS =================

  getMerchantAnalytics = async (days = 30): Promise<Analytics> => {
    const response = await this.axiosInstance.get<{ data: Analytics }>(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/analytic`,
      {
        params: { days },
      }
    );
    return response.data.data;
  };

  getMerchantTransactions = async (
    params: {
      limit?: number;
      offset?: number;
      status?: string;
      startDate?: string;
      endDate?: string;
    } = {}
  ): Promise<{ transactions: Transaction[]; total: number }> => {
    const response = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/transaction`,
      { params }
    );
    return response.data;
  };

  getTransactionVolume = async (
    interval: "hourly" | "daily" = "daily"
  ): Promise<any[]> => {
    const response = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/transaction-volume`,
      {
        params: { interval },
      }
    );
    return response.data.data;
  };

  getRevenueBreakdown = async () => {
    const res = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/revenue`
    );
    return res.data.data;
  };

  getRiskAnalytics = async () => {
    return this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/risk`
    );
  };

  // ================= WEBHOOKS =================

  configureWebhook = async (url: string, events: string[]) => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/webhooks/configure`,
      { url, events }
    );
  };

  verifyWebhook = async (token: string) => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/webhooks/verify`,
      { token }
    );
  };

  rotateWebhookSecret = async () => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/webhooks/rotate-secret`
    );
  };

  getWebhookDeliveries = async (limit = 50): Promise<WebhookDelivery[]> => {
    const response = await this.axiosInstance.get(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/webhooks/deliveries`,
      {
        params: { limit },
      }
    );
    return response.data.data;
  };

  getWebhookDelivery = async (id: string): Promise<WebhookDelivery> => {
    const response = await this.axiosInstance.get(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/webhooks/deliveries/${id}`
    );
    return response.data.data;
  };

  retryWebhook = async (id: string) => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/webhooks/deliveries/${id}/retry`
    );
  };

  // ================= HELPER METHODS =================

  /**
   * Get environment display name
   */
  getEnvironmentDisplay(): string {
    return this.currentEnvironment === "live" ? "Live Mode" : "Test Mode";
  }

  /**
   * Get environment badge color
   */
  getEnvironmentColor(): "green" | "blue" {
    return this.currentEnvironment === "live" ? "green" : "blue";
  }

  /**
   * Get balance for current environment
   */
  getCurrentBalance(): number {
    if (!this.merchant) return 0;
    return this.currentEnvironment === "live"
      ? Number(this.merchant.liveBalance)
      : Number(this.merchant.testBalance);
  }
}

// Export singleton instance
const api = new ApiClient();
export default api;

// Export types
export type { Environment };
