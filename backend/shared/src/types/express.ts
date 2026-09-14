// backend/shared/src/types/express.ts
import { ApiKeyEnvironment } from "../generated/prisma";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";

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
        // firstName: string;
        // lastName: string;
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
