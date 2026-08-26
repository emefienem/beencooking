// backend/services/payment/src/jobs/outbox.worker.ts
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { KafkaProducer } from "../kafka/producer";

interface OutboxRow {
  id: string;
  type: string;
  payload: any;
  createdAt: Date;
}

/**
 * type -> how to publish it. Add an entry here for every new outbox event
 * type; the worker itself stays generic.
 */
const PUBLISHERS: Record<
  string,
  (kafka: KafkaProducer, payload: any) => Promise<void>
> = {
  "dispute.created": (kafka, p) =>
    kafka.publishDisputeCreated(
      p.disputeId,
      p.transactionId,
      p.merchantId,
      p.amount,
      p.currency,
      p.reason,
      p.environment,
    ),
  "dispute.resolved": (kafka, p) =>
    kafka.publishDisputeResolved(
      p.disputeId,
      p.transactionId,
      p.merchantId,
      p.outcome,
      p.environment,
    ),
  "dispute.response.submitted": (kafka, p) =>
    kafka.publishDisputeResponseSubmitted(
      p.disputeId,
      p.transactionId,
      p.merchantId,
      p.response,
      p.evidenceIds,
      p.environment,
    ),
};

export class OutboxWorker {
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  constructor(
    private shardRouter: ShardRouter,
    private kafka: KafkaProducer,
    private intervalMs = 5000,
    private batchSizePerShard = 50,
  ) {}

  start(): void {
    this.timer = setInterval(() => {
      this.tick().catch((err) =>
        Logger.error("Outbox worker tick failed", { error: err.message }),
      );
    }, this.intervalMs);
    Logger.info("Outbox worker started", { intervalMs: this.intervalMs });
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    if (this.ticking) return; // don't overlap runs if a batch takes longer than intervalMs
    this.ticking = true;

    try {
      if (!SystemFlagGuard.isWebhooksEnabled()) return;

      const perShardResults = await this.shardRouter.executeAcrossShards((db) =>
        db.outboxEvent.findMany({
          where: { status: "PENDING" },
          orderBy: { createdAt: "asc" },
          take: this.batchSizePerShard,
        }),
      );

      const events: OutboxRow[] = perShardResults
        .flat()
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

      for (const event of events) {
        await this.publishOne(event);
      }
    } finally {
      this.ticking = false;
    }
  }

  private async publishOne(event: OutboxRow): Promise<void> {
    const publisher = PUBLISHERS[event.type];
    if (!publisher) {
      Logger.warn("No publisher registered for outbox event type", {
        type: event.type,
        id: event.id,
      });
      return;
    }

    try {
      await publisher(this.kafka, event.payload);

      await this.shardRouter.executeAcrossShards((db) =>
        db.outboxEvent.updateMany({
          where: { id: event.id, status: "PENDING" },
          data: { status: "PUBLISHED", publishedAt: new Date() },
        }),
      );
    } catch (err: any) {
      Logger.error("Outbox event publish failed — will retry next tick", {
        id: event.id,
        type: event.type,
        error: err.message,
      });

      await this.shardRouter
        .executeAcrossShards((db) =>
          db.outboxEvent.updateMany({
            where: { id: event.id },
            data: { attempts: { increment: 1 }, lastError: err.message },
          }),
        )
        .catch(() => {});
    }
  }
}
