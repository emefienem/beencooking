// backend/services/src/controller/analytics.ts
import { validate } from "@shared/validation/validate";
import {
  analyticsQuerySchema,
  transactionQuerySchema,
} from "../analytics.schema";
import { Request, Response, Router } from "express";
import {
  DisputeStatus,
  Environment,
  Prisma,
  RiskLevel,
  TransactionStatus,
} from "@shared/generated/prisma";
import { Logger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";
import { authenticate } from "../http/middleware";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { buildRecommendation } from "@shared/utils/recommendation";
import { TransactionDailyStats } from "@shared/types/index.types";

// ==================== SAVINGS STATS CONFIG ====================
// These are business assumptions, not platform-measured facts. Keep them
// isolated and clearly labeled so they never get silently treated as real
// metrics downstream (dashboards, merchant-facing copy, finance reports).
const SAVINGS_CONFIG = {
  // € per chargeback/dispute — varies by processor (Stripe/Adyen/Checkout.com
  // all differ). Move to per-merchant config once we support multiple
  // acquirers/processors with different fee schedules.
  CHARGEBACK_FEE_EUR: 35,
  // Reference point only — NOT derived from platform data. Source this from
  // an actual published benchmark before showing it as authoritative.
  INDUSTRY_BENCHMARK_SUCCESS_RATE: 87.5,
  // Retry recovery is fully estimated until we can correlate failed→succeeded
  // attempts via idempotencyKey/retryOf on the transaction itself. Do not
  // treat this as measured revenue.
  ESTIMATED_RETRY_RECOVERY_RATE: 0.05, // 5% of successful tx assumed to be recoveries
  ESTIMATED_RETRY_RECOVERY_AVG_VALUE_EUR: 25,
};

export class AnalyticsController {
  public router: Router;

  constructor(private shardRouter: ShardRouter) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    // ==================== TEST ENVIRONMENT ROUTES ====================
    this.router.get(
      "/v1/test/merchant/analytic",
      authenticate,
      environmentRouteMiddleware,
      validate(analyticsQuerySchema),
      this.getMerchantAnalytics.bind(this),
    );

    this.router.get(
      "/v1/test/merchant/transaction",
      authenticate,
      environmentRouteMiddleware,
      validate(transactionQuerySchema),
      this.getMerchantTransactions.bind(this),
    );

    this.router.get(
      "/v1/test/merchant/transaction/:transactionId/events",
      authenticate,
      environmentRouteMiddleware,
      this.getTransactionEvents.bind(this),
    );

    this.router.get(
      "/v1/test/merchant/transaction-volume",
      authenticate,
      environmentRouteMiddleware,
      this.getTransactionVolume.bind(this),
    );

    this.router.get(
      "/v1/test/merchant/revenue",
      authenticate,
      environmentRouteMiddleware,
      this.getRevenueBreakdown.bind(this),
    );

    this.router.get(
      "/v1/test/merchant/risk",
      authenticate,
      environmentRouteMiddleware,
      this.getRiskAnalytics.bind(this),
    );

    this.router.get(
      "/v1/test/merchant/savings",
      authenticate,
      environmentRouteMiddleware,
      this.getSavingsStats.bind(this),
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.get(
      "/v1/live/merchant/analytic",
      authenticate,
      environmentRouteMiddleware,
      validate(analyticsQuerySchema),
      this.getMerchantAnalytics.bind(this),
    );

    this.router.get(
      "/v1/live/merchant/transaction",
      authenticate,
      environmentRouteMiddleware,
      validate(transactionQuerySchema),
      this.getMerchantTransactions.bind(this),
    );

    this.router.get(
      "/v1/live/merchant/transaction/:transactionId/events",
      authenticate,
      environmentRouteMiddleware,
      this.getTransactionEvents.bind(this),
    );

    this.router.get(
      "/v1/live/merchant/transaction-volume",
      authenticate,
      environmentRouteMiddleware,
      this.getTransactionVolume.bind(this),
    );

    this.router.get(
      "/v1/live/merchant/revenue",
      authenticate,
      environmentRouteMiddleware,
      this.getRevenueBreakdown.bind(this),
    );

    this.router.get(
      "/v1/live/merchant/risk",
      authenticate,
      environmentRouteMiddleware,
      this.getRiskAnalytics.bind(this),
    );

    this.router.get(
      "/v1/live/merchant/savings",
      authenticate,
      environmentRouteMiddleware,
      this.getSavingsStats.bind(this),
    );
  }

  private async getMerchantTransactions(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;
      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
      const { limit, offset, status, startDate, endDate } = req.query;

      const result = await this.getMerchantTransactionsHandler(
        merchantId,
        userId,
        environment,
        {
          limit: limit ? Number(limit) : undefined,
          offset: offset ? Number(offset) : undefined,
          status: status as TransactionStatus | undefined,
          startDate: startDate ? new Date(startDate as string) : undefined,
          endDate: endDate ? new Date(endDate as string) : undefined,
        },
      );

      res.json({ ...result, environment });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async getMerchantTransactionsHandler(
    merchantId: string,
    userId: string,
    environment: Environment,
    options: {
      limit?: number;
      offset?: number;
      status?: TransactionStatus;
      startDate?: Date;
      endDate?: Date;
    } = {},
  ) {
    const { limit = 50, offset = 0, status, startDate, endDate } = options;

    return this.shardRouter.executeScoped(userId, async (db) => {
      const transactions = await db.transaction.findMany({
        where: {
          merchantId,
          environment,
          ...(status && { status }),
          ...(startDate || endDate
            ? {
                createdAt: {
                  ...(startDate && { gte: startDate }),
                  ...(endDate && { lte: endDate }),
                },
              }
            : {}),
        },
        include: {
          refunds: true,
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      });

      const transformedTransactions = transactions.map((tx) => {
        const metadata = (tx.metadata as any) || {};
        const riskSignals = metadata.riskSignals || [];
        const riskSummary = metadata.riskSummary || {
          total_signals: 0,
          critical_signals: 0,
          high_signals: 0,
        };

        return {
          id: tx.id,
          paymentIntentId: tx.paymentIntentId,
          merchantId: tx.merchantId,
          amount: tx.amount,
          fee: tx.fee,
          netAmount: tx.netAmount,
          currency: tx.currency,
          status: tx.status,
          environment: tx.environment,
          paymentMethod: tx.paymentMethod,
          provider: tx.provider,
          paymentType: tx.paymentType,
          ipAddress: tx.ipAddress,
          userAgent: tx.userAgent,
          riskScore: tx.riskScore,
          riskLevel: tx.riskLevel,
          failureReason: tx.failureReason,
          failureCode: tx.failureCode,
          cardLast4: tx.cardLast4,
          cardBrand: tx.cardBrand,
          senderBankName: tx.senderBankName,
          senderAccountMasked: tx.senderAccountMasked,
          refundedAmount: tx.refundedAmount,
          createdAt: tx.createdAt,
          processedAt: tx.processedAt,
          refunds: tx.refunds,
          // Risk analysis from transaction data
          riskAnalysis: {
            score: tx.riskScore ?? 0,
            level: tx.riskLevel ?? "LOW",
            recommendation: buildRecommendation({
              score: tx.riskScore ?? 0,
              level: tx.riskLevel ?? "LOW",
              rulesTriggered: metadata.rulesTriggered ?? [],
            }),
            signals: riskSignals,
            summary: riskSummary,
          },
        };
      });

      const total = await db.transaction.count({
        where: {
          merchantId,
          environment,
          ...(status && { status }),
          ...(startDate || endDate
            ? {
                createdAt: {
                  ...(startDate && { gte: startDate }),
                  ...(endDate && { lte: endDate }),
                },
              }
            : {}),
        },
      });

      return { transactions: transformedTransactions, total, limit, offset };
    });
  }

  private async getTransactionEvents(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;
      const { transactionId } = req.params;

      const events = await this.getTransactionEventsHandler(
        merchantId,
        userId,
        transactionId,
      );

      res.json({ transactionId, events });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async getTransactionEventsHandler(
    merchantId: string,
    userId: string,
    transactionId: string,
  ) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const owns = await db.transaction.findFirst({
        where: { id: transactionId, merchantId },
        select: { paymentIntentId: true },
      });

      if (!owns) throw new Error("Transaction not found");

      const events = await db.paymentEvent.findMany({
        where: {
          merchantId,
          OR: [{ transactionId }, { paymentIntentId: owns.paymentIntentId }],
        },
        orderBy: { occurredAt: "asc" },
        select: {
          id: true,
          type: true,
          source: true,
          status: true,
          message: true,
          provider: true,
          providerRequestId: true,
          metadata: true,
          occurredAt: true,
          // deliberately NOT selecting correlationId/requestId by default
          // add them back in if support wants merchants to be able to quote
          // a correlation ID back when filing a ticket.
        },
      });

      if (events.length === 0) {
        const owns = await db.transaction.findFirst({
          where: { id: transactionId, merchantId },
          select: { id: true },
        });
        if (!owns) throw new Error("Transaction not found");
      }

      return events;
    });
  }

  private async getMerchantAnalytics(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;
      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
      const { days = 30 } = req.query;

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days as string));

      const [summary, daily] = await this.shardRouter.executeScoped(
        userId,
        async (db) => {
          const stats = await db.transaction.aggregate({
            where: {
              merchantId,
              environment,
              status: "SUCCEEDED",
              createdAt: { gte: startDate },
            },
            _sum: { amount: true, fee: true, netAmount: true },
            _count: true,
            _avg: { amount: true },
          });

          const dailyData = await db.$queryRaw<TransactionDailyStats[]>`
          SELECT 
            DATE(created_at) as date,
            COUNT(*)::int as count,
            SUM(amount)::decimal as revenue,
            SUM(net_amount)::decimal as net_revenue,
            AVG(risk_score)::int as avg_risk
          FROM "transactions"
          WHERE merchant_id = ${merchantId}
            AND environment = ${environment}::"Environment"
            AND status = 'SUCCEEDED'
            AND created_at >= ${startDate}
          GROUP BY DATE(created_at)
          ORDER BY date DESC
        `;

          return [stats, dailyData];
        },
      );

      res.json({
        success: true,
        data: {
          summary: {
            totalRevenue: summary._sum.amount,
            totalFees: summary._sum.fee,
            netRevenue: summary._sum.netAmount,
            transactionCount: summary._count,
            avgTransactionAmount: summary._avg.amount,
          },
          daily,
        },
      });
    } catch (error: any) {
      Logger.error("Failed to get merchant analytics", error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  private async getTransactionVolume(req: Request, res: Response) {
    try {
      const { interval = "hourly" } = req.query;
      const userId = req.user?.userId;
      const merchantId = req.merchant?.id;
      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
      const groupBySql =
        interval === "hourly"
          ? Prisma.sql`date_trunc('hour', "created_at")`
          : Prisma.sql`date_trunc('day', "created_at")`;

      const volumeData = await this.shardRouter.executeScoped(
        userId as string,
        async (db) => {
          return db.$queryRaw<
            {
              time_bucket: Date;
              count: number;
              successful: number;
              failed: number;
            }[]
          >(Prisma.sql`
          SELECT 
            ${groupBySql} AS time_bucket,
            COUNT(*)::int AS count,
            SUM(CASE WHEN status = 'SUCCEEDED' THEN 1 ELSE 0 END)::int AS successful,
            SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END)::int AS failed
          FROM "transactions"
          WHERE merchant_id = ${merchantId}
            AND environment = ${environment}::"Environment"
            AND "created_at" >= NOW() - INTERVAL '30 days'
          GROUP BY time_bucket
          ORDER BY time_bucket ASC
        `);
        },
      );

      res.json({ success: true, data: volumeData });
    } catch (error: any) {
      Logger.error("Failed to get transaction volume", error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  private async getRevenueBreakdown(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;

      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";

      const breakdown = await this.shardRouter.executeScoped(
        userId,
        async (db) => {
          return db.transaction.groupBy({
            by: ["paymentMethod"],
            where: {
              merchantId,
              environment,
              status: "SUCCEEDED",
              createdAt: {
                gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
              },
            },
            _sum: { amount: true },
            _count: true,
          });
        },
      );

      res.json({ success: true, data: breakdown });
    } catch (error: any) {
      Logger.error("Failed to get revenue breakdown", error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  private async getRiskAnalytics(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;
      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";

      // aggregate transaction risk data
      const raw = await this.shardRouter.executeScoped(userId, async (db) => {
        return db.transaction.groupBy({
          by: ["riskLevel"], // group by transaction's risk level
          where: {
            merchantId,
            environment,
          },
          _count: { _all: true }, // total transactions per risk level
          _avg: { riskScore: true }, // average risk score per level
        });
      });

      // transform raw data into dashboard-friendly format
      const data = raw.map((row) => ({
        level: row.riskLevel,
        count: row._count._all,
        avgScore: Math.round(row._avg.riskScore ?? 0),
      }));

      res.json({ success: true, data });
    } catch (error: any) {
      Logger.error("Failed to get risk analytics", error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getSavingsStats(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;
      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
      const { days = 30 } = req.query;

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - Number(days));

      const stats = await this.shardRouter.executeScoped(userId, async (db) => {
        const [
          blocked,
          customerWonDisputes,
          merchantWonDisputes,
          openDisputes,
          totalTx,
          successfulTx,
          fastTrackedCount,
          reviewedApprovedCount,
        ] = await Promise.all([
          // Fraud prevented
          db.transaction.aggregate({
            where: {
              merchantId,
              environment,
              riskLevel: RiskLevel.BLOCKED,
              createdAt: { gte: startDate },
            },
            _count: true,
            _sum: { amount: true },
          }),

          // Merchant lost (customer won)
          db.dispute.aggregate({
            where: {
              merchantId,
              environment,
              status: DisputeStatus.CUSTOMER_WON,
              createdAt: { gte: startDate },
            },
            _count: true,
            _sum: { amount: true },
          }),

          // Merchant won
          db.dispute.aggregate({
            where: {
              merchantId,
              environment,
              status: DisputeStatus.MERCHANT_WON,
              createdAt: { gte: startDate },
            },
            _count: true,
            _sum: { amount: true },
          }),

          // Still open
          db.dispute.aggregate({
            where: {
              merchantId,
              environment,
              status: DisputeStatus.OPEN,
              createdAt: { gte: startDate },
            },
            _count: true,
            _sum: { amount: true },
          }),

          db.transaction.count({
            where: {
              merchantId,
              environment,
              createdAt: { gte: startDate },
            },
          }),

          db.transaction.count({
            where: {
              merchantId,
              environment,
              status: TransactionStatus.SUCCEEDED,
              createdAt: { gte: startDate },
            },
          }),

          db.transaction.count({
            where: {
              merchantId,
              environment,
              createdAt: { gte: startDate },
              riskLevel: RiskLevel.LOW,
              riskScore: { lt: 30 },
              status: TransactionStatus.SUCCEEDED,
            },
          }),

          db.transaction.count({
            where: {
              merchantId,
              environment,
              createdAt: { gte: startDate },
              riskLevel: {
                in: [RiskLevel.HIGH, RiskLevel.MEDIUM],
              },
              riskScore: {
                gt: 60,
                lt: 90,
              },
              status: TransactionStatus.SUCCEEDED,
            },
          }),
        ]);

        // ---------- REAL metrics ----------
        const blockedTransactions = blocked._count || 0;
        const blockedValue = Number(blocked._sum.amount || 0);

        const customerWonCount = customerWonDisputes._count || 0;
        const customerWonAmount = Number(customerWonDisputes._sum.amount || 0);

        const merchantWonCount = merchantWonDisputes._count || 0;
        const merchantWonAmount = Number(merchantWonDisputes._sum.amount || 0);

        const openDisputesCount = openDisputes._count || 0;
        const openDisputesAmount = Number(openDisputes._sum.amount || 0);

        const yourSuccessRate =
          totalTx > 0 ? (successfulTx / totalTx) * 100 : 0;

        // ---------- ESTIMATED metrics (explicitly labeled, never blended
        // into a "real" figure) ----------
        const estimatedChargebackFeesAvoided =
          blockedTransactions * SAVINGS_CONFIG.CHARGEBACK_FEE_EUR;

        const estimatedRetryRecovery =
          successfulTx *
          SAVINGS_CONFIG.ESTIMATED_RETRY_RECOVERY_RATE *
          SAVINGS_CONFIG.ESTIMATED_RETRY_RECOVERY_AVG_VALUE_EUR;
        // TODO: replace with a real figure once transactions carry a
        // retryOf/idempotencyKey link back to the original failed attempt.
        // Until then this is a rough estimate and must stay labeled as such
        // anywhere it's surfaced (UI, merchant emails, reports).

        const successRateImprovement =
          yourSuccessRate - SAVINGS_CONFIG.INDUSTRY_BENCHMARK_SUCCESS_RATE;

        return {
          // ==================== REAL METRICS ====================
          real: {
            fraudPrevented: {
              count: blockedTransactions,
              value: Number(blockedValue.toFixed(2)),
              description:
                "Transactions blocked before they could be processed.",
            },
            merchantWonDisputes: {
              count: merchantWonCount,
              amount: Number(merchantWonAmount.toFixed(2)),
              description: "Disputes resolved in the merchant's favor.",
            },

            chargebacks: {
              count: customerWonCount,
              amount: Number(customerWonAmount.toFixed(2)),
              description:
                "Disputes won by customers resulting in chargebacks.",
            },
            openDisputes: {
              count: openDisputesCount,
              amount: Number(openDisputesAmount.toFixed(2)),
              description: "Disputes currently awaiting resolution.",
            },
            transactions: {
              total: totalTx,
              successful: successfulTx,
              successRate: Number(yourSuccessRate.toFixed(1)),
              failureRate:
                totalTx > 0 ? Number((100 - yourSuccessRate).toFixed(1)) : 0,
            },
            riskHandling: {
              blockedCount: blockedTransactions,
              fastTrackedCount,
              reviewedApprovedCount,
            },
            disputeWinRate:
              merchantWonCount + customerWonCount > 0
                ? Number(
                    (
                      (merchantWonCount /
                        (merchantWonCount + customerWonCount)) *
                      100
                    ).toFixed(1),
                  )
                : 0,
          },

          // ==================== ESTIMATED METRICS ====================
          estimated: {
            chargebackFeesAvoided: {
              amount: Number(estimatedChargebackFeesAvoided.toFixed(2)),
              basis: `${blockedTransactions} blocked transactions × $${SAVINGS_CONFIG.CHARGEBACK_FEE_EUR} estimated chargeback fee`,
            },

            retryRecovery: {
              amount: Number(estimatedRetryRecovery.toFixed(2)),
              basis: `Assumes ${
                SAVINGS_CONFIG.ESTIMATED_RETRY_RECOVERY_RATE * 100
              }% of successful transactions are retries at an average value of $${SAVINGS_CONFIG.ESTIMATED_RETRY_RECOVERY_AVG_VALUE_EUR}.`,
            },

            successRateVsBenchmark: {
              yourRate: Number(yourSuccessRate.toFixed(1)),
              benchmarkRate: SAVINGS_CONFIG.INDUSTRY_BENCHMARK_SUCCESS_RATE,
              delta: Number(successRateImprovement.toFixed(1)),
              deltaFormatted: `${
                successRateImprovement >= 0 ? "+" : ""
              }${successRateImprovement.toFixed(1)}%`,
              basis: "Compared against the configured industry benchmark.",
            },
          },
        };
      });

      res.json({
        success: true,
        data: stats,
      });
    } catch (error: any) {
      Logger.error("Failed to get savings stats", error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
}
