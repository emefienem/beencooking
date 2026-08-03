"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentEventService = void 0;
const logger_1 = require("../../logger/logger");
/**
 * Writes to PaymentEvent — the investigation timeline, not operational
 * logging. so this is distinct from Logger/AuditLogger: those are for engineers
 * debugging EBINUM; butt this is for merchants/support investigating a payment.
 *
 * `record()` is fire-and-forget by design — losing a timeline event is
 * annoying, not a correctness bug, so it must never slow down or fail the
 * payment path it's describing. Callers should `.catch()` it exactly like
 * the existing Kafka publish calls in PaymentService.
 *
 * `recordInTx()` is for the handful of events (PAYMENT_SUCCEEDED/FAILED,
 * BALANCE_UPDATED) that should only exist if the surrounding DB transaction
 * actually committed — pass the `tx` client from inside a $transaction block.
 */
class PaymentEventService {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    async record(merchantUserId, input) {
        try {
            await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                await db.paymentEvent.create({
                    data: {
                        paymentIntentId: input.paymentIntentId,
                        transactionId: input.transactionId,
                        merchantId: input.merchantId,
                        correlationId: input.correlationId,
                        requestId: input.requestId,
                        type: input.type,
                        source: input.source,
                        status: input.status,
                        message: input.message,
                        provider: input.provider,
                        providerRequestId: input.providerRequestId,
                        providerEventId: input.providerEventId,
                        metadata: input.metadata,
                        occurredAt: input.occurredAt ?? new Date(),
                    },
                });
            });
        }
        catch (err) {
            logger_1.Logger.warn("PaymentEvent write failed", {
                type: input.type,
                paymentIntentId: input.paymentIntentId,
                error: err.message,
            });
        }
    }
    recordInTx(tx, input) {
        return tx.paymentEvent.create({
            data: {
                paymentIntentId: input.paymentIntentId,
                transactionId: input.transactionId,
                merchantId: input.merchantId,
                correlationId: input.correlationId,
                requestId: input.requestId,
                type: input.type,
                source: input.source,
                status: input.status,
                message: input.message,
                provider: input.provider,
                providerRequestId: input.providerRequestId,
                providerEventId: input.providerEventId,
                metadata: input.metadata,
                occurredAt: input.occurredAt ?? new Date(),
            },
        });
    }
}
exports.PaymentEventService = PaymentEventService;
