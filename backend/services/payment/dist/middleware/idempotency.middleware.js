"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdempotencyMiddleware = void 0;
//backend/services/payment/src/middleware/idempotency.middleware.ts
const crypto_1 = __importDefault(require("crypto"));
const payment_errors_1 = require("../errors/payment.errors");
class IdempotencyMiddleware {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    async process(key, scopeId, endpoint, requestBody, operation) {
        const requestHash = this.hash(requestBody);
        const existing = await this.get(key, scopeId);
        if (existing) {
            if (existing.expiresAt < new Date()) {
                await this.delete(key, scopeId);
            }
            else {
                if (existing.requestHash !== requestHash)
                    throw new payment_errors_1.IdempotencyConflictError();
                if (existing.response !== null)
                    return existing.response;
                throw new payment_errors_1.IdempotencyInProgressError();
            }
        }
        this.store(key, scopeId, endpoint, requestHash);
        try {
            const response = await operation();
            await this.update(key, scopeId, response, 200);
            return response;
        }
        catch (error) {
            // await this.update(key, merchantId, { error: error.message }, 500);
            await this.delete(key, scopeId);
            throw error;
        }
    }
    store(key, scopeId, endpoint, requestHash) {
        return this.shardRouter.executeScoped(scopeId, (db) => db.idempotencyKey.create({
            data: {
                key,
                scopeId,
                endpoint,
                requestHash,
                response: undefined,
                statusCode: null,
                expiresAt: new Date(Date.now() + 86400000),
            },
        }));
    }
    get(key, scopeId) {
        return this.shardRouter.executeScoped(scopeId, (db) => db.idempotencyKey.findUnique({
            where: { key_scopeId: { key, scopeId } },
        }));
    }
    update(key, scopeId, response, statusCode) {
        return this.shardRouter.executeScoped(scopeId, (db) => db.idempotencyKey.update({
            where: { key_scopeId: { key, scopeId } },
            data: { response, statusCode },
        }));
    }
    delete(key, scopeId) {
        return this.shardRouter.executeScoped(scopeId, (db) => db.idempotencyKey.delete({
            where: { key_scopeId: { key, scopeId } },
        }));
    }
    hash(body) {
        return crypto_1.default
            .createHash("sha256")
            .update(JSON.stringify(body))
            .digest("hex");
    }
}
exports.IdempotencyMiddleware = IdempotencyMiddleware;
