// backend/services/payment/src/jobs/recover-stuck-intents.job.ts
import { ShardRouter } from "@shared/database/shard-router";
import { PaymentIntentStatus } from "@shared/generated/prisma";
import { Logger } from "@shared/logger/logger";

const PROCESSING_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes

export async function recoverStuckPaymentIntents(shardRouter: ShardRouter) {
  const threshold = new Date(Date.now() - PROCESSING_TIMEOUT_MS);

  const stuckIntents = await shardRouter.executeGlobal((db) =>
    db.paymentIntent.findMany({
      where: {
        status: PaymentIntentStatus.PROCESSING,
        processingStartedAt: { lt: threshold },
        transaction: null,
      },
      select: {
        id: true,
        merchant: { select: { userId: true } },
      },
      take: 100,
    })
  );

  if (!stuckIntents) throw new Error("No stucked intents");

  for (const intent of stuckIntents) {
    await shardRouter.executeScoped(intent.merchant.userId, async (db) => {
      await db.paymentIntent.update({
        where: { id: intent.id },
        data: {
          status: PaymentIntentStatus.REQUIRES_CONFIRMATION,
          processingStartedAt: null,
        },
      });
    });

    Logger.warn("Recovered stuck payment intent", {
      paymentIntentId: intent.id,
    });
  }
}
