import { ShardRouter } from "@shared/database/shard-router";
import { CustomerSubscriptionService } from "src/service/customer-subscription.service";
export declare class PaymentJobScheduler {
    private customerSubscriptionService;
    private shardRouter;
    constructor(shardRouter: ShardRouter, customerSubscriptionService: CustomerSubscriptionService);
    start(): void;
    stop(): void;
}
