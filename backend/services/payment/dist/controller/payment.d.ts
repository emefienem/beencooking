import { Router } from "express";
import { PaymentService } from "../service/payment.service";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { RefundService } from "../service/refund.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { StripeService } from "@shared/domain/payments/stripe.service";
import { SubscriptionPlanService } from "../service/subscription-plan.service";
import { CustomerSubscriptionService } from "../service/customer-subscription.service";
import { PayoutService } from "../service/payout.service";
import { StripeConnectService } from "@shared/domain/payments/stripe-connect.service";
export declare class PaymentController {
    private kafkaProducer;
    private redisClient;
    private shardRouter;
    private paymentService;
    private refundService;
    private disputeService;
    private subscriptionPlanService;
    private customerSubscriptionService;
    private stripeService;
    private payoutService;
    private stripeConnectService;
    router: Router;
    private idempotency;
    constructor(kafkaProducer: KafkaProducer, redisClient: RedisClient, shardRouter: ShardRouter, paymentService: PaymentService, refundService: RefundService, disputeService: DisputeService, subscriptionPlanService: SubscriptionPlanService, customerSubscriptionService: CustomerSubscriptionService, stripeService: StripeService, payoutService: PayoutService, stripeConnectService: StripeConnectService);
    private initializeRoutes;
    private env;
    private createPaymentIntent;
    private createSubscriptionPlan;
    private getSubscriptionPlans;
    private getPlan;
    private updateSubscriptionPlan;
    private subscribe;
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
    private submitDisputeResponse;
    private getDisputes;
    private getPayoutAccountStatus;
    private createOnboardingLink;
    private createAccountUpdateLink;
    private getPayouts;
    private initiatePayout;
    private getProviderSettings;
    private updateProviderSettings;
}
