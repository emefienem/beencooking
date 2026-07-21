"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recoverStuckPaymentIntents = recoverStuckPaymentIntents;
const prisma_1 = require("@shared/generated/prisma");
const logger_1 = require("@shared/logger/logger");
const PROCESSING_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes
async function recoverStuckPaymentIntents(shardRouter) {
    const threshold = new Date(Date.now() - PROCESSING_TIMEOUT_MS);
    const stuckIntents = await shardRouter.executeGlobal((db) => db.paymentIntent.findMany({
        where: {
            status: prisma_1.PaymentIntentStatus.PROCESSING,
            processingStartedAt: { lt: threshold },
            transaction: null,
        },
        select: {
            id: true,
            merchant: { select: { userId: true } },
        },
        take: 100,
    }));
    if (!stuckIntents)
        return;
    if (stuckIntents.length === 0) {
        logger_1.Logger.info("No stuck payment intents found");
        return;
    }
    for (const intent of stuckIntents) {
        const recovered = await shardRouter.executeScoped(intent.merchant.userId, async (db) => {
            // Atomic compare-and-swap: only reset if it's STILL processing.
            // Prevents stomping an intent that succeeded/failed between the
            // findMany above and this update.
            const result = await db.paymentIntent.updateMany({
                where: {
                    id: intent.id,
                    status: prisma_1.PaymentIntentStatus.PROCESSING,
                },
                data: {
                    status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                    processingStartedAt: null,
                },
            });
            return result.count > 0;
        });
        if (!recovered) {
            logger_1.Logger.info("Skipped intent — state changed before recovery", {
                paymentIntentId: intent.id,
            });
            continue;
        }
        logger_1.Logger.warn("Recovered stuck payment intent", {
            paymentIntentId: intent.id,
        });
    }
}
