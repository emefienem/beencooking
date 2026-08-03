import { ShardRouter } from "../../database/shard-router";
import { PaymentEventInput } from "../../types/index.types";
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
export declare class PaymentEventService {
    private shardRouter;
    constructor(shardRouter: ShardRouter);
    record(merchantUserId: string, input: PaymentEventInput): Promise<void>;
    recordInTx(tx: any, input: PaymentEventInput): any;
}
//# sourceMappingURL=payment.event.service.d.ts.map