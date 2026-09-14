// backend/shared/guards/system.flag.guard.ts
import { Logger } from "@shared/logger/logger";
import { GlobalPrisma } from "@shared/database/global-prisma";
import { PaymentProvider } from "@shared/generated/prisma";

export class SystemFlagGuard {
  private static cache = new Map<string, string>();
  private static initialized = false;
  // private static redis: RedisClient;

  static async initialize() {
    const flags = await GlobalPrisma.systemSetting.findMany();

    this.cache.clear();

    for (const flag of flags) {
      this.cache.set(flag.key, flag.value);
    }

    this.initialized = true;

    Logger.info(
      `Loaded ${flags.length} system flags into memory (pid=${process.pid})`,
    );
  }

  static async refresh(): Promise<void> {
    try {
      const flags = await GlobalPrisma.systemSetting.findMany();

      for (const flag of flags) {
        this.cache.set(flag.key, flag.value);
      }

      Logger.info("System flag cache refreshed");
    } catch (err: any) {
      Logger.error("Failed to refresh system flags", {
        error: err.message,
      });
    }
  }

  /**
   * Get a system flag value with Redis cache + database fallback
   * Follows the same pattern as AdminService.getSystemFlag()
   */
  private static getSystemFlagValue(key: string, defaultValue: string): string {
    if (!this.initialized) {
      Logger.warn("SystemFlagGuard not initialized");
      return defaultValue;
    }

    return this.cache.get(key) ?? defaultValue;
  }

  /**
   * Check if maintenance mode is active
   * @throws Error if maintenance mode is enabled
   */
  static async ensureNotInMaintenanceMode(): Promise<void> {
    const value = this.getSystemFlagValue("system:maintenance_mode", "false");

    if (value === "true") {
      Logger.warn("Operation blocked: System in maintenance mode");
      throw new Error(
        "System is currently under maintenance. Please try again later.",
      );
    }
  }

  /**
   * Check if payments are enabled
   * @throws Error if payments are disabled
   */
  static ensurePaymentsEnabled(): void {
    const value = this.getSystemFlagValue("system:payments_enabled", "true");

    if (value === "false") {
      Logger.warn("Operation blocked: Payments disabled");
      throw new Error(
        "Payment processing is temporarily unavailable. Please try again later.",
      );
    }
  }

  /**
   * Check if webhooks are enabled
   * @throws Error if webhooks are disabled
   */
  static ensureWebhooksEnabled(): void {
    const value = this.getSystemFlagValue("system:webhooks_enabled", "true");

    if (value === "false") {
      Logger.warn("Webhook blocked: Webhooks disabled");
      throw new Error("Webhook delivery is temporarily disabled.");
    }
  }

  /**
   * Check if risk engine is enabled
   * @throws Error if risk engine is disabled
   */
  static ensureRiskEngineEnabled(): void {
    const value = this.getSystemFlagValue("system:risk_engine_enabled", "true");

    if (value === "false") {
      Logger.warn("Risk scoring blocked: Risk engine disabled");
      throw new Error("Risk assessment is temporarily unavailable.");
    }
  }

  /**
   * Check if a provider is enabled (non-throwing version)
   * Returns false if disabled, allowing graceful degradation
   */
  static isProviderEnabled(provider: PaymentProvider): boolean {
    const key = `system:provider:${provider.toLowerCase()}:enabled`;
    const value = this.getSystemFlagValue(key, "true");
    return value === "true";
  }

  /**
   * Check if risk engine is enabled (non-throwing version)
   * Returns false if disabled, allowing graceful degradation
   */
  static isRiskEngineEnabled(): boolean {
    const value = this.getSystemFlagValue("system:risk_engine_enabled", "true");
    return value === "true";
  }

  /**
   * Check if webhooks are enabled (non-throwing version)
   * Returns false if disabled, allowing graceful degradation
   */
  static isWebhooksEnabled(): boolean {
    const value = this.getSystemFlagValue("system:webhooks_enabled", "true");
    return value === "true";
  }

  /**
   * Batch check multiple flags
   */
  static async checkFlags(
    flags: Array<"maintenance" | "payments" | "webhooks" | "riskEngine">,
  ): Promise<void> {
    for (const flag of flags) {
      switch (flag) {
        case "maintenance":
          await this.ensureNotInMaintenanceMode();
          break;
        case "payments":
          this.ensurePaymentsEnabled();
          break;
        case "webhooks":
          this.ensureWebhooksEnabled();
          break;
        case "riskEngine":
          this.ensureRiskEngineEnabled();
          break;
      }
    }
  }
}
