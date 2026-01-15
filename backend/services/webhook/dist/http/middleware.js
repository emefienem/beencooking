"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
// services/webhook/src/http/middleware.ts
const auth_middleware_1 = require("@shared/middleware/auth.middleware");
const apikey_service_1 = require("../../../../shared/src/domain/api-keys/apikey.service");
const NoTokenVerifier = {
    verifyAccessToken() {
        throw new Error("JWT not supported for webhooks");
    },
};
exports.authenticate = (0, auth_middleware_1.createAuthMiddleware)(apikey_service_1.ApiKeyService, NoTokenVerifier);
