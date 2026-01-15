"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcessorError = exports.IdempotencyConflictError = exports.IdempotencyInProgressError = void 0;
// backend/services/payment/src/errors/payment.error.ts
class IdempotencyInProgressError extends Error {
    constructor() {
        super("Request with this idempotency key is still processing");
        this.name = "IdempotencyInProgressError";
    }
}
exports.IdempotencyInProgressError = IdempotencyInProgressError;
class IdempotencyConflictError extends Error {
    constructor() {
        super("Idempotency key reused with different request payload");
        this.name = "IdempotencyConflictError";
    }
}
exports.IdempotencyConflictError = IdempotencyConflictError;
class ProcessorError extends Error {
    constructor(message) {
        super(message);
        this.name = "ProcessorError";
    }
}
exports.ProcessorError = ProcessorError;
