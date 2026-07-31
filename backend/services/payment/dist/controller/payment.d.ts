import { Router } from "express";
import { PaymentService } from "../service/payment.service";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { RefundService } from "../service/refund.service";
import { DisputeService } from "../service/dispute.service";
import { StripeService } from "../gateway/stripe.service";
import { SubscriptionPlanService } from "../service/subscription-plan.service";
import { CustomerSubscriptionService } from "../service/customer-subscription.service";
export declare class PaymentController {
    private paymentService;
    private refundService;
    private disputeService;
    private subscriptionPlanService;
    private customerSubscriptionService;
    private stripeService;
    private kafkaProducer;
    private redisClient;
    private shardRouter;
    router: Router;
    private idempotency;
    constructor(paymentService: PaymentService, refundService: RefundService, disputeService: DisputeService, subscriptionPlanService: SubscriptionPlanService, customerSubscriptionService: CustomerSubscriptionService, stripeService: StripeService, kafkaProducer: KafkaProducer, redisClient: RedisClient, shardRouter: ShardRouter);
    private initializeRoutes;
    private createPaymentIntent;
    private createSubscriptionPlan;
    private getSubscriptionPlans;
    private getPlan;
    private updateSubscriptionPlan;
    private prepareSubscription;
    private cancelSubscription;
    private pauseSubscription;
    private resumeSubscription;
    /**
     * Confirm payment intent
     * NO AUTH REQUIRED (customer confirms payment anonymously)
     */
    private confirmPayment;
    /**
     * Cancel payment intent
     * NO AUTH REQUIRED (customer cancels checkout)
     */
    private cancelPaymentIntent;
    /**
     * Process payment
     * NO AUTH REQUIRED (customer completes payment anonymously)
     */
    private processPayment;
    private getPayment;
    /**
     * Refund payment
     * REQUIRES MERCHANT AUTH
     */
    private refundPayment;
    private getRefunds;
    private getRefundById;
    private createDispute;
    private resolveDispute;
    private getDisputes;
}
