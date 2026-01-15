//backend/services/merchant/src/http/middleware.ts
import { createAuthMiddleware } from "@shared/middleware/auth.middleware";
import { ApiKeyService } from "@shared/domain/api-keys/apikey.service";
import { AuthTokenVerifier } from "../../../auth/dist/service/auth.verifier.js";
// import { AuthService } from "../../../../services/auth/src/service/auth.service";

export const authenticate = createAuthMiddleware(
  ApiKeyService,
  AuthTokenVerifier
);
