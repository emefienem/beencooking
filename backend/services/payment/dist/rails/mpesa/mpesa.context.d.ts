import { ShardRouter } from "@shared/database/shard-router";
interface StoreMpesaContextInput {
    checkoutRequestId: string;
    merchantId: string;
    actorId: string;
    phoneNumber: string;
    amount: number;
    currency: string;
}
export declare class MpesaContextService {
    private readonly shardRouter;
    constructor(shardRouter: ShardRouter);
    store(input: StoreMpesaContextInput): Promise<{
        merchantId: string;
        amount: number;
        currency: string;
        id: string;
        paymentActorId: string;
        status: string;
        createdAt: Date;
        riskScore: number;
        updatedAt: Date;
        checkoutRequestId: string;
        phoneNumber: string;
        riskRecommendation: string;
    }>;
    updateStatus(merchantId: string, checkoutRequestId: string, status: string): Promise<{
        merchantId: string;
        amount: number;
        currency: string;
        id: string;
        paymentActorId: string;
        status: string;
        createdAt: Date;
        riskScore: number;
        updatedAt: Date;
        checkoutRequestId: string;
        phoneNumber: string;
        riskRecommendation: string;
    }>;
    getByCheckoutId(merchantId: string, checkoutRequestId: string): Promise<{
        merchantId: string;
        amount: number;
        currency: string;
        id: string;
        paymentActorId: string;
        status: string;
        createdAt: Date;
        riskScore: number;
        updatedAt: Date;
        checkoutRequestId: string;
        phoneNumber: string;
        riskRecommendation: string;
    } | null>;
}
export {};
