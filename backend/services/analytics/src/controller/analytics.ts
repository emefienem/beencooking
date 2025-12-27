import { validate } from "@shared/validation/validate";
import {
  analyticsQuerySchema,
  transactionQuerySchema,
} from "../analytics.schema";
import { Request, Response, Router } from "express";
import {
  Environment,
  Prisma,
  TransactionStatus,
} from "@shared/generated/prisma";
import { TransactionDailyStats } from "services/payment/src/types/payment.types";
import { Logger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";
import { authenticate } from "@shared/middleware/auth.middleware";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";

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
      this.getMerchantAnalytics.bind(this)
    );

    this.router.get(
      "/v1/test/merchant/transaction",
      authenticate,
      environmentRouteMiddleware,
      validate(transactionQuerySchema),
      this.getMerchantTransactionsHandler.bind(this)
    );

    this.router.get(
      "/v1/test/merchant/transaction-volume",
      authenticate,
      environmentRouteMiddleware,
      this.getTransactionVolume.bind(this)
    );

    this.router.get(
      "/v1/test/merchant/revenue",
      authenticate,
      environmentRouteMiddleware,
      this.getRevenueBreakdown.bind(this)
    );

    this.router.get(
      "/v1/test/merchant/risk",
      authenticate,
      environmentRouteMiddleware,
      this.getRiskAnalytics.bind(this)
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.get(
      "/v1/live/merchant/analytic",
      authenticate,
      environmentRouteMiddleware,
      validate(analyticsQuerySchema),
      this.getMerchantAnalytics.bind(this)
    );

    this.router.get(
      "/v1/live/merchant/transaction",
      authenticate,
      environmentRouteMiddleware,
      validate(transactionQuerySchema),
      this.getMerchantTransactionsHandler.bind(this)
    );

    this.router.get(
      "/v1/live/merchant/transaction-volume",
      authenticate,
      environmentRouteMiddleware,
      this.getTransactionVolume.bind(this)
    );

    this.router.get(
      "/v1/live/merchant/revenue",
      authenticate,
      environmentRouteMiddleware,
      this.getRevenueBreakdown.bind(this)
    );

    this.router.get(
      "/v1/live/merchant/risk",
      authenticate,
      environmentRouteMiddleware,
      this.getRiskAnalytics.bind(this)
    );

    // this.router.get(
    //   "/merchant/analytic",
    //   authenticate,
    //   validate(analyticsQuerySchema),
    //   this.getMerchantAnalytics.bind(this)
    // );

    // this.router.get(
    //   "/merchant-transaction",
    //   authenticate,
    //   validate(transactionQuerySchema),
    //   this.getMerchantTransactionsHandler.bind(this)
    // );

    // this.router.get(
    //   "/volume",
    //   authenticate,
    //   this.getTransactionVolume.bind(this)
    // );
    // this.router.get(
    //   "/revenue",
    //   authenticate,
    //   this.getRevenueBreakdown.bind(this)
    // );
    // this.router.get("/risk", authenticate, this.getRiskAnalytics.bind(this));
  }

  private async getMerchantTransactionsHandler(req: Request, res: Response) {
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id!;
      const pathEnv = req.pathEnvironment;
      const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
      const { limit, offset, status, startDate, endDate } = req.query;

      const result = await this.getMerchantTransactions(
        merchantId,
        userId,
        environment,
        {
          limit: limit ? Number(limit) : undefined,
          offset: offset ? Number(offset) : undefined,
          status: status as TransactionStatus | undefined,
          startDate: startDate ? new Date(startDate as string) : undefined,
          endDate: endDate ? new Date(endDate as string) : undefined,
        }
      );

      res.json({ ...result, environment });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async getMerchantTransactions(
    merchantId: string,
    userId: string,
    environment: Environment,
    options: {
      limit?: number;
      offset?: number;
      status?: TransactionStatus;
      startDate?: Date;
      endDate?: Date;
    } = {}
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
        include: { refunds: true },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      });

      const total = await db.transaction.count({
        where: {
          merchantId,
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

      return { transactions, total, limit, offset };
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
          FROM transactions
          WHERE merchant_id = ${merchantId}
            AND status = 'SUCCEEDED'
            AND created_at >= ${startDate}
          GROUP BY DATE(created_at)
          ORDER BY date DESC
        `;

          return [stats, dailyData];
        }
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
          WHERE environment = ${environment}::"Environment"
            AND "created_at" >= NOW() - INTERVAL '30 days'
          GROUP BY time_bucket
          ORDER BY time_bucket ASC
        `);
        }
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
        }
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

      const riskDistribution = await this.shardRouter.executeScoped(
        userId,
        async (db) => {
          return db.riskScore.groupBy({
            by: ["level"],
            where: {
              paymentIntent: {
                merchantId,
                environment,
              },
            },
            _count: true,
            _avg: { score: true },
          });
        }
      );

      res.json({ success: true, data: riskDistribution });
    } catch (error: any) {
      Logger.error("Failed to get risk analytics", error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
}
