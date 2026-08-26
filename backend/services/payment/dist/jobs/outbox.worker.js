"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OutboxWorker = void 0;
const logger_1 = require("@shared/logger/logger");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
/**
 * type -> how to publish it. Add an entry here for every new outbox event
 * type; the worker itself stays generic.
 */
const PUBLISHERS = {
    "dispute.created": (kafka, p) => kafka.publishDisputeCreated(p.disputeId, p.transactionId, p.merchantId, p.amount, p.currency, p.reason, p.environment),
    "dispute.resolved": (kafka, p) => kafka.publishDisputeResolved(p.disputeId, p.transactionId, p.merchantId, p.outcome, p.environment),
    "dispute.response.submitted": (kafka, p) => kafka.publishDisputeResponseSubmitted(p.disputeId, p.transactionId, p.merchantId, p.response, p.evidenceIds, p.environment),
};
class OutboxWorker {
    constructor(shardRouter, kafka, intervalMs = 5000, batchSizePerShard = 50) {
        this.shardRouter = shardRouter;
        this.kafka = kafka;
        this.intervalMs = intervalMs;
        this.batchSizePerShard = batchSizePerShard;
        this.timer = null;
        this.ticking = false;
    }
    start() {
        this.timer = setInterval(() => {
            this.tick().catch((err) => logger_1.Logger.error("Outbox worker tick failed", { error: err.message }));
        }, this.intervalMs);
        logger_1.Logger.info("Outbox worker started", { intervalMs: this.intervalMs });
    }
    stop() {
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    async tick() {
        if (this.ticking)
            return; // don't overlap runs if a batch takes longer than intervalMs
        this.ticking = true;
        try {
            if (!system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled())
                return;
            const perShardResults = await this.shardRouter.executeAcrossShards((db) => db.outboxEvent.findMany({
                where: { status: "PENDING" },
                orderBy: { createdAt: "asc" },
                take: this.batchSizePerShard,
            }));
            const events = perShardResults
                .flat()
                .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
            for (const event of events) {
                await this.publishOne(event);
            }
        }
        finally {
            this.ticking = false;
        }
    }
    async publishOne(event) {
        const publisher = PUBLISHERS[event.type];
        if (!publisher) {
            logger_1.Logger.warn("No publisher registered for outbox event type", {
                type: event.type,
                id: event.id,
            });
            return;
        }
        try {
            await publisher(this.kafka, event.payload);
            await this.shardRouter.executeAcrossShards((db) => db.outboxEvent.updateMany({
                where: { id: event.id, status: "PENDING" },
                data: { status: "PUBLISHED", publishedAt: new Date() },
            }));
        }
        catch (err) {
            logger_1.Logger.error("Outbox event publish failed — will retry next tick", {
                id: event.id,
                type: event.type,
                error: err.message,
            });
            await this.shardRouter
                .executeAcrossShards((db) => db.outboxEvent.updateMany({
                where: { id: event.id },
                data: { attempts: { increment: 1 }, lastError: err.message },
            }))
                .catch(() => { });
        }
    }
}
exports.OutboxWorker = OutboxWorker;
