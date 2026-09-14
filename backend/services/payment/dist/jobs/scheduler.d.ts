import { ShardRouter } from "@shared/database/shard-router";
import { CustomerSubscriptionService } from "src/service/customer-subscription.service";
import { PayoutService } from "src/service/payout.service";
import { RefundService } from "src/service/refund.service";
export declare class PaymentJobScheduler {
    private refundService;
    private customerSubscriptionService;
    private payoutService;
    private shardRouter;
    constructor(shardRouter: ShardRouter, refundService: RefundService, customerSubscriptionService: CustomerSubscriptionService, payoutService: PayoutService);
    start(): void;
    stop(): void;
}
