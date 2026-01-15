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
        throw new Error("No stucked intents");
    for (const intent of stuckIntents) {
        await shardRouter.executeScoped(intent.merchant.userId, async (db) => {
            await db.paymentIntent.update({
                where: { id: intent.id },
                data: {
                    status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                    processingStartedAt: null,
                },
            });
        });
        logger_1.Logger.warn("Recovered stuck payment intent", {
            paymentIntentId: intent.id,
        });
    }
}
