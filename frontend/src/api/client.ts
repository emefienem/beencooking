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
  Environment,
  PaymentFailureCode,
  SubscriptionPlan,
  UpdateSubscriptionPlanData,
  CreateSubscriptionPlanData,
  PrepareSubscriptionData,
  PrepareSubscriptionResponse,
  PaymentEvent,
  Payout,
  Price,
  CreatePriceData,
  UpdateProductData,
  Product,
  CreateProductData,
  AppNotification,
} from "../types/index.types";
import { hardLogout } from "./hardLogout";
import type { KYCStatusResponse, SubmitKYCInput } from "@/types/kyc";
import { IS_DEMO } from "@/config/app";

const AUTH_URL = import.meta.env.VITE_AUTH_URL;
const PAYMENT_URL = import.meta.env.VITE_PAYMENT_URL;
const WEBHOOK_URL = import.meta.env.VITE_WEBHOOK_URL;
const MERCHANT_URL = import.meta.env.VITE_MERCHANT_URL;
const ANALYTICS_URL = import.meta.env.VITE_ANALYTICS_URL;

interface FailedRequest {
  resolve: (token: string) => void;
  reject: (error: any) => void;
}

type CreatePaymentData = {
  amount: number;
  currency: string;
  description?: string;
  merchantCustomerRef?: string;
  metadata?: Record<string, any>;
};

class ApiClient {
  private axiosInstance: AxiosInstance;
  private currentEnvironment: Environment;
  private merchant: Merchant | null = null;

  private isRefreshing = false;
  private failedQueue: FailedRequest[] = [];

  constructor() {
    // Load environment from localStorage or default to test
    // this.currentEnvironment =
    //   (localStorage.getItem("environment") as Environment) || "test";

    // this.axiosInstance = axios.create({
    //   headers: { "Content-Type": "application/json" },
    // });
    if (typeof window !== "undefined") {
      this.currentEnvironment =
        (localStorage.getItem("environment") as Environment) || "test";
    } else {
      this.currentEnvironment = "test";
    }
    this.axiosInstance = axios.create({
      headers: { "Content-Type": "application/json" },
    });

    // ================= REQUEST INTERCEPTOR =================
    // Fix: Single interceptor, not nested
    this.axiosInstance.interceptors.request.use((config) => {
      // Only add auth token if NOT a public endpoint
      if (!config.public && typeof window !== "undefined") {
        const token = localStorage.getItem("access_token");
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
      return config;
    });

    // ================= RESPONSE INTERCEPTOR =================
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => this.handleAuthError(error),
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

    // const isLoginEndpoint = originalRequest.url?.includes("/login");
    const skipEndpoints = ["/login", "/register", "/refresh", "/demo"];
    const shouldSkip = skipEndpoints.some((ep) =>
      originalRequest.url?.includes(ep),
    );

    if (originalRequest.public) {
      return Promise.reject(error);
    }
    if (
      error.response?.status !== 401 ||
      originalRequest._retry ||
      shouldSkip
    ) {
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
      hardLogout();
      return Promise.reject(err);
    } finally {
      this.isRefreshing = false;
    }
  }

  // private forceLogout() {
  //   localStorage.removeItem("access_token");
  //   localStorage.removeItem("refresh_token");
  //   localStorage.removeItem("environment");
  //   this.merchant = null;
  //   window.location.href = "/login";
  // }
  // ================= ENVIRONMENT MANAGEMENT =================
  /** get current environment */
  getEnvironment(): Environment {
    if (IS_DEMO) return "test";

    return this.currentEnvironment;
  }

  /** get environment prefix for API routes */
  private getEnvPrefix(): string {
    return `/v1/${this.getEnvironment()}`;
  }

  /** switch environment with validation */
  async setEnvironment(env: Environment): Promise<void> {
    if (IS_DEMO && env === "live") {
      throw new Error("Live mode is unavailable in the demo environment.");
    }
    // Validate live mode access
    if (env === "live") {
      if (!this.merchant) await this.getMerchant();

      if (!this.merchant?.canUseLive) {
        throw new Error(
          "Cannot switch to live mode. Please complete KYC verification first.",
        );
      }
    }

    this.currentEnvironment = env;
    // localStorage.setItem("environment", env);
    if (typeof window !== "undefined") {
      localStorage.setItem("environment", env);
    }
  }

  setEnvironmentDirect(env: Environment): void {
    if (IS_DEMO && env === "live") {
      this.currentEnvironment = "test";

      if (typeof window !== "undefined") {
        localStorage.setItem("environment", "test");
      }

      return;
    }

    this.currentEnvironment = env;

    if (typeof window !== "undefined") {
      localStorage.setItem("environment", env);
    }
  }

  /** check if can use live mode */
  canUseLiveMode(): boolean {
    return this.merchant?.canUseLive || false;
  }

  // ================= AUTH =================
  enterDemo = async () => {
    const response = await this.axiosInstance.post<{
      accessToken: string;
      refreshToken: string;
      user: {
        userId: string;
        email: string;
        role: User["role"];
        isDemo: boolean;
      };
      redirectUrl: string;
      isDemo: boolean;
      environment: Environment;
      demoExpiresAt: string;
    }>(`${AUTH_URL}/demo`, {}, {
      public: true,
    } as AxiosRequestConfig);

    const {
      accessToken,
      refreshToken,
      user,
      redirectUrl,
      isDemo,
      environment,
      demoExpiresAt,
    } = response.data;

    if (typeof window !== "undefined") {
      localStorage.setItem("access_token", accessToken);
      localStorage.setItem("refresh_token", refreshToken);
      localStorage.setItem("environment", "test");
    }

    this.currentEnvironment = "test";
    this.merchant = null;

    return {
      accessToken,
      refreshToken,
      user,
      redirectUrl,
      isDemo,
      environment,
      demoExpiresAt,
    };
  };
  login = async (email: string, password: string) => {
    const response = await this.axiosInstance.post<{
      data: { accessToken: string; user: User; refreshToken: string };
    }>(`${AUTH_URL}/login`, { email, password });

    // if (response.data.data.accessToken) {
    //   localStorage.setItem("access_token", response.data.data.accessToken);
    // }
    if (response.data.data.accessToken && typeof window !== "undefined") {
      localStorage.setItem("access_token", response.data.data.accessToken);
      localStorage.setItem("refresh_token", response.data.data.refreshToken);
    }

    return response;
  };

  register = async (data: {
    email: string;
    password: string;
    role: string;
    businessName: string;
    country: string;
  }) => {
    return this.axiosInstance.post(`${AUTH_URL}/register`, data);
  };

  logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("environment");
    this.merchant = null;
    window.location.href = "/login";
  };

  requestPasswordReset = async (email: string) => {
    return this.axiosInstance.post(`${AUTH_URL}/password-reset`, {
      email,
    });
  };

  confirmPasswordReset = async (token: string, newPassword: string) => {
    return this.axiosInstance.post(`${AUTH_URL}/password-reset/confirm`, {
      token,
      newPassword,
    });
  };

  // ==================== TWO-FACTOR AUTHENTICATION ====================
  setup2FA = async () => {
    return this.axiosInstance.post(`${AUTH_URL}/2fa/setup`);
  };

  enable2FA = async (code: string) => {
    return this.axiosInstance.post(`${AUTH_URL}/2fa/enable`, {
      code,
    });
  };

  disable2FA = async (code: string) => {
    return this.axiosInstance.post(`${AUTH_URL}/2fa/disable`, {
      code,
    });
  };

  getActiveCountries = async () => {
    const response = await this.axiosInstance.get<{ countries: any[] }>(
      `${MERCHANT_URL}/countries`,
    );
    return response.data.countries;
  };

  getCountryDetails = async (code: string) => {
    const response = await this.axiosInstance.get(
      `${MERCHANT_URL}/countries/${code}`,
    );
    return response.data;
  };
  // ================= MERCHANT =================

  getMerchant = async (): Promise<Merchant> => {
    const response = await this.axiosInstance.get(
      `${MERCHANT_URL}${this.getEnvPrefix()}/me`,
    );

    this.merchant = response.data;

    if (!this.merchant) throw new Error("Merchant not found");

    // auto-switch to test if live not available and currently in live
    if (this.currentEnvironment === "live" && !this.merchant.canUseLive) {
      this.currentEnvironment = "test";
      localStorage.setItem("environment", "test");
    }

    return this.merchant;
  };

  updateMerchant = async (data: any) => {
    return this.axiosInstance.patch(
      `${MERCHANT_URL}${this.getEnvPrefix()}/update`,
      data,
    );
  };

  submitKyc = async (data: SubmitKYCInput) => {
    const res = await this.axiosInstance.post(
      `${MERCHANT_URL}/v1/kyc/submit`,
      data,
    );
    return res.data;
  };

  resubmitKyc = async (data: SubmitKYCInput) => {
    const res = await this.axiosInstance.post<{
      success: boolean;
      message: string;
    }>(`${MERCHANT_URL}/v1/kyc/resubmit`, data);
    return res.data;
  };

  getKycStatus = async (): Promise<KYCStatusResponse> => {
    const res = this.axiosInstance.get<KYCStatusResponse>(
      `${MERCHANT_URL}/v1/kyc/status`,
    );
    return (await res).data;
  };

  // uploadDocument = async (
  //   file: File,
  //   purpose: "identity" | "proof_of_address" | "business_registration",
  // ) => {
  //   const formData = new FormData();

  //   formData.append("file", file);
  //   formData.append("purpose", purpose);

  //   const res = await this.axiosInstance.post(
  //     `${MERCHANT_URL}/v1/documents/upload`,
  //     formData,
  //   );
  //   return res.data;
  // };

  getMyAuditlogs = async (limit?: number) => {
    return this.axiosInstance.get(
      `${MERCHANT_URL}${this.getEnvPrefix()}/audit-logs`,
      {
        params: { limit },
      },
    );
  };

  // ================= API KEYS =================
  createApiKey = async (data: {
    name: string;
    environment: "TEST" | "LIVE";
  }) => {
    return this.axiosInstance.post(
      `${MERCHANT_URL}${this.getEnvPrefix()}/api-keys`,
      data,
    );
  };

  getApiKeys = async (): Promise<ApiKeyInfo> => {
    const response = await this.axiosInstance.get<ApiKeyInfo>(
      `${MERCHANT_URL}${this.getEnvPrefix()}/api-keys`,
    );
    return response.data;
  };

  async canShowSimulation(): Promise<boolean> {
    const keyInfo = await this.getApiKeys();
    return keyInfo.capabilities.simulation === true;
  }

  revokeApiKey = async (keyId: string) => {
    return this.axiosInstance.post(
      `${MERCHANT_URL}${this.getEnvPrefix()}/api-keys/${keyId}/revoke`,
    );
  };

  // ================= PAYMENTS =================
  createPaymentIntent = async (
    data: CreatePaymentData,
    idempotencyKey?: string,
  ) => {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }

    return this.axiosInstance.post<{ data: PaymentIntent }>(
      `${PAYMENT_URL}${this.getEnvPrefix()}/create-intent`,
      data,
      { headers },
    );
  };

  createSubscriptionPlan = async (
    data: CreateSubscriptionPlanData,
    // idempotencyKey?: string,
  ) => {
    // const headers: Record<string, string> = {};

    // if (idempotencyKey) {
    //   headers["Idempotency-Key"] = idempotencyKey;
    // }

    return this.axiosInstance.post<{
      data: SubscriptionPlan;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/plans`, data);
  };

  getSubscriptionPlans = async () => {
    return this.axiosInstance.get<{
      data: SubscriptionPlan[];
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/plans`);
  };

  getPlan = async (planId: string) => {
    return this.axiosInstance.get<{ data: SubscriptionPlan }>(
      `${PAYMENT_URL}${this.getEnvPrefix()}/plan`,
      { params: { planId } },
    );
  };

  updateSubscriptionPlan = async (
    planId: string,
    data: UpdateSubscriptionPlanData,
  ) => {
    return this.axiosInstance.patch<{
      data: SubscriptionPlan;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/plans/${planId}`, data);
  };

  prepareSubscription = async (
    planId: string,
    data: PrepareSubscriptionData,
    idempotencyKey?: string,
  ) => {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }
    return this.axiosInstance.post<{ data: PrepareSubscriptionResponse }>(
      `${PAYMENT_URL}${this.getEnvPrefix()}/plans/${planId}/subscribe`,
      data,
      { headers },
    );
  };

  cancelSubscription = async (
    subscriptionId: string,
    cancelAtPeriodEnd = true,
  ) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/subscriptions/${subscriptionId}/cancel`,
      {
        cancelAtPeriodEnd,
      },
    );
  };

  pauseSubscription = async (
    subscriptionId: string,
    reason?: string,
    resumeAt?: string,
  ) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/subscriptions/${subscriptionId}/pause`,
      {
        reason,
        resumeAt,
      },
    );
  };

  resumeSubscription = async (subscriptionId: string) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/subscriptions/${subscriptionId}/resume`,
    );
  };

  getPaymentIntent = async (id: string) => {
    return this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/intents/${id}`,
      { public: true } as AxiosRequestConfig,
    );
  };

  confirmPaymentIntent = async (id: string) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/confirm-intent/${id}`,
      {},
      { public: true } as AxiosRequestConfig,
    );
  };

  cancelPaymentIntent = async (id: string) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/cancel-intent/${id}`,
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
      phoneNumber?: string;
      provider?: string;
      simulation?: {
        outcome?: "success" | "fail";
        failureCode?: PaymentFailureCode;
      };
    },
    idempotencyKey?: string,
  ) => {
    const headers: Record<string, string> = {};

    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }

    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/process-payment/${id}`,
      data,
      { headers, public: true } as AxiosRequestConfig,
    );
  };

  // ==================== PRODUCTS ====================
  getProducts = async (includeArchived = false) => {
    return this.axiosInstance.get<{
      data: Product[];
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/get-products`, {
      params: {
        includeArchived,
      },
    });
  };

  createProduct = async (data: CreateProductData) => {
    return this.axiosInstance.post<{
      data: Product;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/products`, data);
  };

  getProduct = async (productId: string) => {
    return this.axiosInstance.get<{
      data: Product;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/products/${productId}`);
  };

  updateProduct = async (productId: string, data: UpdateProductData) => {
    return this.axiosInstance.patch<{
      data: Product;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/products/${productId}`, data);
  };

  archiveProduct = async (productId: string) => {
    return this.axiosInstance.post<{
      data: Product;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/products/${productId}/archive`);
  };

  // ==================== PRICES ====================
  createPrice = async (productId: string, data: CreatePriceData) => {
    return this.axiosInstance.post<{
      data: Price;
    }>(
      `${PAYMENT_URL}${this.getEnvPrefix()}/products/${productId}/prices`,
      data,
    );
  };

  deactivatePrice = async (priceId: string) => {
    return this.axiosInstance.post<{
      data: Price;
    }>(`${PAYMENT_URL}${this.getEnvPrefix()}/prices/${priceId}/deactivate`);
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
      data,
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
      { params },
    );

    return res.data;
  };

  getRefundById = async (id: string) => {
    const res = await this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/get-refund/${id}`,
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
      data,
    );
  };

  resolveDispute = async (
    disputeId: string,
    outcome: "MERCHANT_WON" | "CUSTOMER_WON",
  ) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/disputes/${disputeId}/resolve`,
      { outcome },
    );
  };

  submitDisputeResponse = async (
    id: string,
    data: { response: string; evidenceIds?: string[] },
  ) => {
    const response = this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/disputes/${id}/respond`,
      data,
    );
    return (await response).data.data;
  };
  getDisputes = async (
    status:
      | "OPEN"
      | "RESPONSE_SUBMITTED"
      | "UNDER_REVIEW"
      | "MERCHANT_WON"
      | "CUSTOMER_WON"
      | "ALL" = "ALL",
  ): Promise<Dispute[]> => {
    const params = status === "ALL" ? {} : { status };
    const response = await this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/disputes`,
      {
        params,
      },
    );

    return response.data.data;
  };

  getOpenDisputeCount = async (): Promise<number> => {
    const disputes = await this.getDisputes("OPEN");
    return disputes.length;
  };

  // ================= PAYOUTS =================
  getPayoutStatus = async () => {
    const response = await this.axiosInstance.get(
      `${PAYMENT_URL}/live/merchant/payout-status`,
    );

    return response.data.data;
  };

  getPayouts = async (): Promise<Payout[]> => {
    const response = await this.axiosInstance.get(
      `${PAYMENT_URL}${this.getEnvPrefix()}/merchant/payouts`,
    );

    return response.data.data;
  };

  createPayout = async (amount: string) => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}${this.getEnvPrefix()}/merchant/initiate-payouts`,
      {
        amount,
      },
    );
  };

  createPayoutOnboardingLink = async () => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}/live/merchant/payout-account/onboarding-link`,
    );
  };

  createPayoutAccountUpdateLink = async () => {
    return this.axiosInstance.post(
      `${PAYMENT_URL}/live/merchant/payout-account/update-link`,
    );
  };

  // ================= ANALYTICS =================
  getMerchantAnalytics = async (days = 30): Promise<Analytics> => {
    const response = await this.axiosInstance.get<{ data: Analytics }>(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/analytic`,
      {
        params: { days },
      },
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
    } = {},
  ): Promise<{ transactions: Transaction[]; total: number }> => {
    const response = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/transaction`,
      { params },
    );
    return response.data;
  };

  getTransactionEvents = async (
    transactionId: string,
  ): Promise<{ transactionId: string; events: PaymentEvent[] }> => {
    const response = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/transaction/${transactionId}/events`,
    );
    return response.data;
  };

  getTransactionVolume = async (
    interval: "hourly" | "daily" = "daily",
  ): Promise<any[]> => {
    const response = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/transaction-volume`,
      {
        params: { interval },
      },
    );
    return response.data.data;
  };

  getRevenueBreakdown = async () => {
    const res = await this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/revenue`,
    );
    return res.data.data;
  };

  getRiskAnalytics = async () => {
    return this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/risk`,
    );
  };

  getSavingsStats = async ({ days }: { days: number }) => {
    return this.axiosInstance.get(
      `${ANALYTICS_URL}${this.getEnvPrefix()}/merchant/savings?days=${days}`,
    );
  };

  // ================= WEBHOOKS =================
  getWebhookConfig = async (): Promise<{
    url: string | null;
    verified: boolean;
    events: string[];
  }> => {
    const response = await this.axiosInstance.get(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/config`,
    );
    return response.data.data;
  };

  configureWebhook = async (url: string, events: string[]) => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/configure`,
      { url, events },
    );
  };

  verifyWebhook = async (token: string) => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/verify`,
      { token },
    );
  };

  rotateWebhookSecret = async () => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/rotate-secret`,
    );
  };

  getWebhookDeliveries = async (limit = 50): Promise<WebhookDelivery[]> => {
    const response = await this.axiosInstance.get(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/deliveries`,
      {
        params: { limit },
      },
    );
    return response.data.data;
  };

  getWebhookDelivery = async (id: string): Promise<WebhookDelivery> => {
    const response = await this.axiosInstance.get(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/deliveries/${id}`,
    );
    return response.data.data;
  };

  retryWebhook = async (id: string) => {
    return this.axiosInstance.post(
      `${WEBHOOK_URL}${this.getEnvPrefix()}/deliveries/${id}/retry`,
    );
  };

  getNotifications = async (params?: {
    unreadOnly?: boolean;
    limit?: number;
    offset?: number;
  }) => {
    return this.axiosInstance
      .get(`${MERCHANT_URL}/v1/notifications`, { params })
      .then((r) => r.data.data as AppNotification[]);
  };

  getUnreadNotificationCount = async () => {
    return this.axiosInstance
      .get(`${MERCHANT_URL}/v1/notifications/unread-count`)
      .then((r) => r.data.data.count as number);
  };

  markNotificationRead = async (id: string) => {
    return this.axiosInstance
      .post(`${MERCHANT_URL}/v1/notifications/${id}/read`)
      .then((r) => r.data.data);
  };

  markAllNotificationsRead = async () => {
    return this.axiosInstance
      .post(`${MERCHANT_URL}/v1/notifications/read-all`)
      .then((r) => r.data.data);
  };

  submitSupportTicket = async (input: {
    category: string;
    subject: string;
    message: string;
  }) => {
    return this.axiosInstance
      .post(`${MERCHANT_URL}/support/tickets`, input)
      .then((res) => res.data);
  };

  submitPublicSupportTicket = async (input: {
    name?: string;
    email: string;
    category: string;
    subject: string;
    message: string;
  }) => {
    return this.axiosInstance
      .post(`${MERCHANT_URL}/public/support/tickets`, input)
      .then((res) => res.data);
  };

  getProviderSettings = async () => {
    const res = await this.axiosInstance.get(
      `${PAYMENT_URL}/v1/get-provider-settings`,
    );

    console.log(res.data);
    return res.data;
  };

  updateProviderSettings = async (body: {
    providerRoutingMode?: string;
    preferredProvider?: string | null;
    enabledProviders?: string[];
  }) => {
    return this.axiosInstance
      .patch(`${PAYMENT_URL}/v1/provider-settings`, body)
      .then((res) => res.data);
  };
}

const api = new ApiClient();
export default api;

export type { Environment };
