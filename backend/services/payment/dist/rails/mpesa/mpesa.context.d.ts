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
        id: string;
        merchantId: string;
        paymentActorId: string;
        amount: number;
        currency: string;
        status: string;
        riskScore: number;
        createdAt: Date;
        updatedAt: Date;
        checkoutRequestId: string;
        phoneNumber: string;
        riskRecommendation: string;
    }>;
    updateStatus(merchantId: string, checkoutRequestId: string, status: string): Promise<{
        id: string;
        merchantId: string;
        paymentActorId: string;
        amount: number;
        currency: string;
        status: string;
        riskScore: number;
        createdAt: Date;
        updatedAt: Date;
        checkoutRequestId: string;
        phoneNumber: string;
        riskRecommendation: string;
    }>;
    getByCheckoutId(merchantId: string, checkoutRequestId: string): Promise<{
        id: string;
        merchantId: string;
        paymentActorId: string;
        amount: number;
        currency: string;
        status: string;
        riskScore: number;
        createdAt: Date;
        updatedAt: Date;
        checkoutRequestId: string;
        phoneNumber: string;
        riskRecommendation: string;
    } | null>;
}
export {};
