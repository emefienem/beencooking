import { Router } from "express";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
export declare class PaymentController {
    private kafkaProducer;
    private redisClient;
    private shardRouter;
    router: Router;
    private paymentService;
    private refundService;
    private disputeService;
    private idempotency;
    constructor(kafkaProducer: KafkaProducer, redisClient: RedisClient, shardRouter: ShardRouter);
    private initializeRoutes;
    private createPaymentIntent;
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
    private recoverPayment;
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
