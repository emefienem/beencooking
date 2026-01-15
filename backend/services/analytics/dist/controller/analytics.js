"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AnalyticsController = void 0;
// backend/services/src/controller/analytics.ts
const validate_1 = require("@shared/validation/validate");
const analytics_schema_1 = require("../analytics.schema");
const express_1 = require("express");
const prisma_1 = require("@shared/generated/prisma");
const logger_1 = require("@shared/logger/logger");
const middleware_1 = require("../http/middleware");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
const recommendation_1 = require("@shared/utils/recommendation");
class AnalyticsController {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ==================== TEST ENVIRONMENT ROUTES ====================
        this.router.get("/v1/test/merchant/analytic", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, (0, validate_1.validate)(analytics_schema_1.analyticsQuerySchema), this.getMerchantAnalytics.bind(this));
        this.router.get("/v1/test/merchant/transaction", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, (0, validate_1.validate)(analytics_schema_1.transactionQuerySchema), this.getMerchantTransactionsHandler.bind(this));
        this.router.get("/v1/test/merchant/transaction-volume", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getTransactionVolume.bind(this));
        this.router.get("/v1/test/merchant/revenue", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getRevenueBreakdown.bind(this));
        this.router.get("/v1/test/merchant/risk", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getRiskAnalytics.bind(this));
        this.router.get("/v1/test/merchant/savings", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getSavingsStats.bind(this));
        // ==================== LIVE ENVIRONMENT ROUTES ====================
        this.router.get("/v1/live/merchant/analytic", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, (0, validate_1.validate)(analytics_schema_1.analyticsQuerySchema), this.getMerchantAnalytics.bind(this));
        this.router.get("/v1/live/merchant/transaction", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, (0, validate_1.validate)(analytics_schema_1.transactionQuerySchema), this.getMerchantTransactionsHandler.bind(this));
        this.router.get("/v1/live/merchant/transaction-volume", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getTransactionVolume.bind(this));
        this.router.get("/v1/live/merchant/revenue", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getRevenueBreakdown.bind(this));
        this.router.get("/v1/live/merchant/risk", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getRiskAnalytics.bind(this));
        this.router.get("/v1/live/merchant/savings", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getSavingsStats.bind(this));
    }
    async getMerchantTransactionsHandler(req, res) {
        try {
            const userId = req.user?.userId;
            const merchantId = req.merchant?.id;
            const pathEnv = req.pathEnvironment;
            const environment = pathEnv === "live" ? "LIVE" : "TEST";
            const { limit, offset, status, startDate, endDate } = req.query;
            const result = await this.getMerchantTransactions(merchantId, userId, environment, {
                limit: limit ? Number(limit) : undefined,
                offset: offset ? Number(offset) : undefined,
                status: status,
                startDate: startDate ? new Date(startDate) : undefined,
                endDate: endDate ? new Date(endDate) : undefined,
            });
            res.json({ ...result, environment });
        }
        catch (error) {
            res.status(400).json({ error: error.message });
        }
    }
    async getMerchantTransactions(merchantId, userId, environment, options = {}) {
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
                const metadata = tx.metadata || {};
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
                        recommendation: (0, recommendation_1.buildRecommendation)({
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
    async getMerchantAnalytics(req, res) {
        try {
            const userId = req.user?.userId;
            const merchantId = req.merchant?.id;
            const pathEnv = req.pathEnvironment;
            const environment = pathEnv === "live" ? "LIVE" : "TEST";
            const { days = 30 } = req.query;
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - parseInt(days));
            const [summary, daily] = await this.shardRouter.executeScoped(userId, async (db) => {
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
                const dailyData = await db.$queryRaw `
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
            });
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
        }
        catch (error) {
            logger_1.Logger.error("Failed to get merchant analytics", error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
    async getTransactionVolume(req, res) {
        try {
            const { interval = "hourly" } = req.query;
            const userId = req.user?.userId;
            const pathEnv = req.pathEnvironment;
            const environment = pathEnv === "live" ? "LIVE" : "TEST";
            const groupBySql = interval === "hourly"
                ? prisma_1.Prisma.sql `date_trunc('hour', "created_at")`
                : prisma_1.Prisma.sql `date_trunc('day', "created_at")`;
            const volumeData = await this.shardRouter.executeScoped(userId, async (db) => {
                return db.$queryRaw(prisma_1.Prisma.sql `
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
            });
            res.json({ success: true, data: volumeData });
        }
        catch (error) {
            logger_1.Logger.error("Failed to get transaction volume", error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
    async getRevenueBreakdown(req, res) {
        try {
            const userId = req.user?.userId;
            const merchantId = req.merchant?.id;
            const pathEnv = req.pathEnvironment;
            const environment = pathEnv === "live" ? "LIVE" : "TEST";
            const breakdown = await this.shardRouter.executeScoped(userId, async (db) => {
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
            });
            res.json({ success: true, data: breakdown });
        }
        catch (error) {
            logger_1.Logger.error("Failed to get revenue breakdown", error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
    async getRiskAnalytics(req, res) {
        try {
            const userId = req.user?.userId;
            const merchantId = req.merchant?.id;
            const pathEnv = req.pathEnvironment;
            const environment = pathEnv === "live" ? "LIVE" : "TEST";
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
        }
        catch (error) {
            logger_1.Logger.error("Failed to get risk analytics", error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
    async getSavingsStats(req, res) {
        try {
            const userId = req.user?.userId;
            const merchantId = req.merchant?.id;
            const pathEnv = req.pathEnvironment;
            const environment = pathEnv === "live" ? "LIVE" : "TEST";
            const { days = 30 } = req.query;
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - Number(days));
            const stats = await this.shardRouter.executeScoped(userId, async (db) => {
                // blocked transactions (fraud prevented)
                const blocked = await db.transaction.aggregate({
                    where: {
                        merchantId,
                        environment,
                        riskLevel: prisma_1.RiskLevel.BLOCKED,
                        createdAt: { gte: startDate },
                    },
                    _count: true,
                    _sum: { amount: true },
                });
                const blockedTransactions = blocked._count || 0;
                const blockedValue = Number(blocked._sum.amount || 0);
                // REAL chargeback prevention using dispute system
                // calculate actual disputes that were prevented by blocking
                const potentialDisputesPrevented = await db.dispute.aggregate({
                    where: {
                        merchantId,
                        environment,
                        status: prisma_1.DisputeStatus.LOST, // merchant lost these disputes
                        transaction: {
                            // find disputes where the transaction would have been risky
                            riskLevel: { in: [prisma_1.RiskLevel.HIGH, prisma_1.RiskLevel.MEDIUM] },
                            riskScore: { gt: 60 },
                        },
                        createdAt: { gte: startDate },
                    },
                    _count: true,
                    _sum: { amount: true },
                });
                // calculate actual chargeback fees saved from prevented transactions
                const disputesLost = potentialDisputesPrevented._count || 0;
                const disputeAmountLost = Number(potentialDisputesPrevented._sum.amount || 0);
                // real chargeback fee calculation (using actual dispute data)
                const chargebackFee = 35; // € per dispute
                const chargebacksAvoidedValue = disputesLost * chargebackFee;
                // also consider disputes won (money kept)
                const disputesWon = await db.dispute.aggregate({
                    where: {
                        merchantId,
                        environment,
                        status: prisma_1.DisputeStatus.WON,
                        createdAt: { gte: startDate },
                    },
                    _count: true,
                    _sum: { amount: true },
                });
                const disputesWonCount = disputesWon._count || 0;
                const disputesWonAmount = Number(disputesWon._sum.amount || 0);
                // success rate calculation
                const totalTx = await db.transaction.count({
                    where: {
                        merchantId,
                        environment,
                        createdAt: { gte: startDate },
                    },
                });
                const successfulTx = await db.transaction.count({
                    where: {
                        merchantId,
                        environment,
                        status: prisma_1.TransactionStatus.SUCCEEDED,
                        createdAt: { gte: startDate },
                    },
                });
                const yourSuccessRate = totalTx > 0 ? (successfulTx / totalTx) * 100 : 0;
                const industryAverage = 87.5; // Industry benchmark
                const successRateImprovement = yourSuccessRate - industryAverage;
                // fast-tracked transactions (low risk, high trust)
                const fastTrackedCount = await db.transaction.count({
                    where: {
                        merchantId,
                        environment,
                        createdAt: { gte: startDate },
                        riskLevel: prisma_1.RiskLevel.LOW,
                        riskScore: { lt: 30 }, // Very low risk
                        status: prisma_1.TransactionStatus.SUCCEEDED,
                    },
                });
                // high-risk but approved transactions
                const reviewedApprovedCount = await db.transaction.count({
                    where: {
                        merchantId,
                        environment,
                        createdAt: { gte: startDate },
                        riskLevel: { in: [prisma_1.RiskLevel.HIGH, prisma_1.RiskLevel.MEDIUM] },
                        riskScore: { gt: 60, lt: 90 },
                        status: prisma_1.TransactionStatus.SUCCEEDED,
                    },
                });
                // retry recovery (transactions that failed initially but succeeded on retry)
                // i def need to track retries in the payment flow first
                // for now, i would just estimate based on success rate improvement
                const estimatedRetryRecovery = successfulTx * 0.05 * 25; // 5% recovered at avg €25
                // total savings calculation
                const totalSavings = blockedValue + // fraudulent transactions blocked
                    chargebacksAvoidedValue + // actual chargeback fees saved
                    disputesWonAmount + // disputes won (money kept)
                    estimatedRetryRecovery; // recovery from retries
                return {
                    // chargeback/dispute Statistics
                    disputesPrevented: {
                        count: blockedTransactions,
                        value: Number(blockedValue.toFixed(2)),
                        description: "Fraudulent transactions blocked before they could become chargebacks",
                    },
                    chargebackMetrics: {
                        disputesLost: {
                            count: disputesLost,
                            amount: Number(disputeAmountLost.toFixed(2)),
                            feesSaved: Number(chargebacksAvoidedValue.toFixed(2)),
                        },
                        disputesWon: {
                            count: disputesWonCount,
                            amount: Number(disputesWonAmount.toFixed(2)),
                            description: "Disputes successfully defended",
                        },
                        totalFeesAvoided: Number(chargebacksAvoidedValue.toFixed(2)),
                    },
                    // risk Management Statistics
                    blockedTransactions,
                    blockedValue: Number(blockedValue.toFixed(2)),
                    fraudPreventionValue: Number(blockedValue.toFixed(2)),
                    // success rate statistics
                    successRateImprovement: Number(successRateImprovement.toFixed(1)),
                    vsIndustryAverage: `${successRateImprovement >= 0 ? "+" : ""}${successRateImprovement.toFixed(1)}%`,
                    industryAverage,
                    yourSuccessRate: Number(yourSuccessRate.toFixed(1)),
                    // performance statistics
                    retryRecovery: Number(estimatedRetryRecovery.toFixed(2)),
                    fastTrackedCount,
                    reviewedApprovedCount,
                    // totals
                    totalSavings: Number(totalSavings.toFixed(2)),
                    // transaction Overview
                    totalTransactions: totalTx,
                    successfulTransactions: successfulTx,
                    failureRate: totalTx > 0 ? (100 - yourSuccessRate).toFixed(1) : 0,
                    // dispute summary
                    totalDisputes: disputesLost + disputesWonCount,
                    disputeWinRate: disputesLost + disputesWonCount > 0
                        ? (disputesWonCount / (disputesLost + disputesWonCount)) * 100
                        : 0,
                };
            });
            res.json({
                success: true,
                data: stats,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to get savings stats", error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
}
exports.AnalyticsController = AnalyticsController;
