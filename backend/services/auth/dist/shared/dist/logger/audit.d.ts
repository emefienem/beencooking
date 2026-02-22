import { Environment } from "../generated/prisma";
import { ShardRouter } from "../database/shard-router";
export declare class AuditService {
    private readonly shardRouter;
    constructor(shardRouter: ShardRouter);
    log(params: {
        environment: Environment;
        merchantId?: string;
        userId?: string;
        actor: string;
        actorType?: "USER" | "MERCHANT" | "CUSTOMER" | "SYSTEM";
        action: string;
        resource?: string;
        resourceId?: string;
        ipAddress?: string;
        userAgent?: string;
        metadata?: Record<string, any>;
    }): Promise<void>;
    getMerchantLogs(merchantId: string, environment: Environment, limit?: number): Promise<{
        id: string;
        environment: import("../generated/prisma").$Enums.Environment | null;
        createdAt: Date;
        actor: string;
        actorType: string | null;
        action: string;
        resource: string | null;
        resourceId: string | null;
        ipAddress: string | null;
        userAgent: string | null;
        metadata: import("../generated/prisma/runtime/library").JsonValue;
    }[] | null>;
    getAllLogs(filters?: {
        merchantId?: string;
        environment: Environment;
        userId?: string;
        action?: string;
        actorType?: string;
        startDate?: Date;
        endDate?: Date;
    }, limit?: number): Promise<{
        id: string;
        merchantId: string | null;
        environment: import("../generated/prisma").$Enums.Environment | null;
        createdAt: Date;
        userId: string | null;
        actor: string;
        actorType: string | null;
        action: string;
        resource: string | null;
        resourceId: string | null;
        ipAddress: string | null;
        userAgent: string | null;
        metadata: import("../generated/prisma/runtime/library").JsonValue;
    }[] | null>;
}
//# sourceMappingURL=audit.d.ts.map