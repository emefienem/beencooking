"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthTokenVerifier = void 0;
const auth_service_1 = require("./auth.service");
exports.AuthTokenVerifier = {
    verifyAccessToken(token) {
        return auth_service_1.AuthService.verifyAccessToken(token);
    },
};
