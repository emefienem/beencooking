// services/payment/src/http/middleware.ts
import { createAuthMiddleware } from "@shared/middleware/auth.middleware";
import { ApiKeyService } from "@shared/domain/api-keys/apikey.service";
// import { AuthService } from "../../../auth/src/service/auth.service";

import { AuthTokenVerifier } from "../../../auth/dist/service/auth.verifier.js";
export const authenticate = createAuthMiddleware(
  ApiKeyService,
  AuthTokenVerifier
);
