import { CustomerSubscriptionService } from "../service/customer-subscription.service";
export declare class SubscriptionEventConsumer {
    private subscriptionService;
    private brokers;
    private kafka;
    private consumer;
    private connected;
    constructor(subscriptionService: CustomerSubscriptionService, brokers?: string[]);
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    private handleMessage;
    private handlePaymentIntentFinalized;
}
