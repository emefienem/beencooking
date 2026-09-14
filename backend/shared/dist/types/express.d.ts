import { ApiKeyEnvironment } from "../generated/prisma";
import { MerchantMode } from "../domain/environment/merchant.mode";
declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: string;
                email: string;
                role: string;
            };
            merchant?: {
                id: string;
                businessName: string;
                isDemo: boolean;
            };
            apiKey?: {
                name: string;
                environment: ApiKeyEnvironment;
                mode: MerchantMode;
            };
            customer?: {
                id: string;
            };
            correlationId?: string;
            requestId?: string;
            validated?: unknown;
            pathEnvironment: "test" | "live";
            environment?: ApiKeyEnvironment;
            merchantMode?: MerchantMode;
        }
    }
}
export {};
//# sourceMappingURL=express.d.ts.map