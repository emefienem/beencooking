import { ShardRouter } from "@shared/database/shard-router";
import { CustomerSubscriptionService } from "src/service/customer-subscription.service";
import { PayoutService } from "src/service/payout.service";
export declare class PaymentJobScheduler {
    private customerSubscriptionService;
    private payoutService;
    private shardRouter;
    constructor(shardRouter: ShardRouter, customerSubscriptionService: CustomerSubscriptionService, payoutService: PayoutService);
    start(): void;
    stop(): void;
}
