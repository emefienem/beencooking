"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MpesaContextService = void 0;
class MpesaContextService {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    async store(input) {
        return this.shardRouter.executeScoped(input.merchantId, async (db) => {
            return db.mpesaPaymentContext.create({
                data: {
                    checkoutRequestId: input.checkoutRequestId,
                    merchantId: input.merchantId,
                    paymentActorId: input.actorId,
                    phoneNumber: input.phoneNumber,
                    amount: Math.round(input.amount * 100),
                    currency: input.currency,
                    riskScore: 0,
                    riskRecommendation: "",
                    status: "initiated",
                },
            });
        });
    }
    async updateStatus(merchantId, checkoutRequestId, status) {
        return this.shardRouter.executeScoped(merchantId, async (db) => {
            return db.mpesaPaymentContext.update({
                where: {
                    checkoutRequestId_merchantId: {
                        checkoutRequestId,
                        merchantId,
                    },
                },
                data: { status },
            });
        });
    }
    async getByCheckoutId(merchantId, checkoutRequestId) {
        return this.shardRouter.executeScoped(merchantId, async (db) => {
            return db.mpesaPaymentContext.findUnique({
                where: {
                    checkoutRequestId_merchantId: {
                        checkoutRequestId,
                        merchantId,
                    },
                },
            });
        });
    }
}
exports.MpesaContextService = MpesaContextService;
