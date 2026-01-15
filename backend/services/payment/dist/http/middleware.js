"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
// services/payment/src/http/middleware.ts
const auth_middleware_1 = require("@shared/middleware/auth.middleware");
const apikey_service_1 = require("@shared/domain/api-keys/apikey.service");
// import { AuthService } from "../../../auth/src/service/auth.service";
const auth_verifier_js_1 = require("../../../auth/dist/service/auth.verifier.js");
exports.authenticate = (0, auth_middleware_1.createAuthMiddleware)(apikey_service_1.ApiKeyService, auth_verifier_js_1.AuthTokenVerifier);
