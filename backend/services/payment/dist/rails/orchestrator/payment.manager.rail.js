"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentManager = void 0;
class PaymentManager {
    constructor() {
        this.rails = new Map();
    }
    registerRail(method, rail) {
        this.rails.set(method, rail);
    }
    async initialize() {
        const initPromises = Array.from(this.rails.values()).map((rail) => rail.initialize());
        await Promise.all(initPromises);
    }
    async healthCheck() {
        const statuses = new Map();
        for (const [method, rail] of this.rails.entries()) {
            try {
                const status = await rail.healthCheck();
                statuses.set(method, status);
            }
            catch (error) {
                statuses.set(method, {
                    healthy: false,
                    lastCheck: new Date(),
                    details: { error: error.message },
                });
            }
        }
        return statuses;
    }
    getRail(method) {
        const rail = this.rails.get(method);
        if (!rail)
            throw new Error(`Payment rail not configured for method: ${method}`);
        return rail;
    }
    async authorizePayment(method, request) {
        const rail = this.getRail(method);
        return rail.authorizePayment(request);
    }
    async capturePayment(method, authId, amount) {
        const rail = this.getRail(method);
        return rail.capturePayment(authId, amount);
    }
    async voidPayment(method, authId) {
        const rail = this.getRail(method);
        return rail.voidPayment(authId);
    }
    async refundPayment(method, transactionId, amount) {
        const rail = this.getRail(method);
        return rail.refundPayment(transactionId, amount);
    }
}
exports.PaymentManager = PaymentManager;
