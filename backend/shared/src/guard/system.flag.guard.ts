// backend/shared/guards/system-flag.guard.ts
import { RedisClient } from "@shared/database/redis";
import { Logger } from "@shared/logger/logger";

export class SystemFlagGuard {
  private static redis: RedisClient;

  static initialize(redis: RedisClient) {
    this.redis = redis;
  }

  /**
   * Check if maintenance mode is active
   * @throws Error if maintenance mode is enabled
   */
  static async ensureNotInMaintenanceMode(): Promise<void> {
    const isMaintenanceMode = await this.redis.get("system:maintenance_mode");

    if (isMaintenanceMode === "true") {
      Logger.warn("Operation blocked: System in maintenance mode");
      throw new Error(
        "System is currently under maintenance. Please try again later."
      );
    }
  }

  /**
   * Check if payments are enabled
   * @throws Error if payments are disabled
   */
  static async ensurePaymentsEnabled(): Promise<void> {
    const paymentsEnabled = await this.redis.get("system:payments_enabled");

    if (paymentsEnabled === "false") {
      Logger.warn("Operation blocked: Payments disabled");
      throw new Error(
        "Payment processing is temporarily unavailable. Please try again later."
      );
    }
  }

  /**
   * Check if webhooks are enabled
   * @throws Error if webhooks are disabled
   */
  static async ensureWebhooksEnabled(): Promise<void> {
    const webhooksEnabled = await this.redis.get("system:webhooks_enabled");

    if (webhooksEnabled === "false") {
      Logger.warn("Webhook blocked: Webhooks disabled");
      throw new Error("Webhook delivery is temporarily disabled.");
    }
  }

  /**
   * Check if risk engine is enabled
   * @throws Error if risk engine is disabled
   */
  static async ensureRiskEngineEnabled(): Promise<void> {
    const riskEngineEnabled = await this.redis.get(
      "system:risk_engine_enabled"
    );

    if (riskEngineEnabled === "false") {
      Logger.warn("Risk scoring blocked: Risk engine disabled");
      throw new Error("Risk assessment is temporarily unavailable.");
    }
  }

  /**
   * Check if risk engine is enabled (non-throwing version)
   * Returns false if disabled, allowing graceful degradation
   */
  static async isRiskEngineEnabled(): Promise<boolean> {
    const riskEngineEnabled = await this.redis.get(
      "system:risk_engine_enabled"
    );
    return riskEngineEnabled !== "false";
  }

  /**
   * Check if webhooks are enabled (non-throwing version)
   * Returns false if disabled, allowing graceful degradation
   */
  static async isWebhooksEnabled(): Promise<boolean> {
    const webhooksEnabled = await this.redis.get("system:webhooks_enabled");
    return webhooksEnabled !== "false";
  }

  /**
   * Batch check multiple flags
   */
  static async checkFlags(
    flags: Array<"maintenance" | "payments" | "webhooks" | "riskEngine">
  ): Promise<void> {
    const checks = flags.map((flag) => {
      switch (flag) {
        case "maintenance":
          return this.ensureNotInMaintenanceMode();
        case "payments":
          return this.ensurePaymentsEnabled();
        case "webhooks":
          return this.ensureWebhooksEnabled();
        case "riskEngine":
          return this.ensureRiskEngineEnabled();
      }
    });

    await Promise.all(checks);
  }
}
