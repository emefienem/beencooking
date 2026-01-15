"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
// services/auth/src/http/middleware.ts
const auth_middleware_1 = require("../../../../shared/src/middleware/auth.middleware");
const auth_service_1 = require("../service/auth.service");
const NoApiKeyVerifier = {
    async verify() {
        return null;
    },
};
exports.authenticate = (0, auth_middleware_1.createAuthMiddleware)(NoApiKeyVerifier, auth_service_1.AuthService);
