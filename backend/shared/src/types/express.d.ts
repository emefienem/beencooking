// backend/shared/src/types/express.d.ts
import { ApiKeyEnvironment, Merchant } from "../generated/prisma";
import {
  loginSchema,
  registerSchema,
} from "../../services/auth/src/validation/auth.schema";
import { createPaymentIntentSchema } from "../../services/payment/src/payment.schema";
import { z } from "zod";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";

// infer types from the schemas
type RegisterInput = z.infer<typeof registerSchema>;
type LoginInput = z.infer<typeof loginSchema>;
type CreatePaymentIntentInput = z.infer<typeof createPaymentIntentSchema>;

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
      validated?: RegisterInput | LoginInput | CreatePaymentIntentInput | any;
      pathEnvironment: "test" | "live";
      environment?: ApiKeyEnvironment;
      merchantMode?: MerchantMode;
    }
  }
}

export {};
