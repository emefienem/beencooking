// backend/services/payment/src/rails/mpesa/mpesa.context.service.ts
import { ShardRouter } from "@shared/database/shard-router";
import { RiskResult } from "../../risk/risk.types";

interface StoreMpesaContextInput {
  checkoutRequestId: string;
  merchantId: string;
  actorId: string;
  phoneNumber: string;
  amount: number;
  currency: string;
  risk: RiskResult;
}

export class MpesaContextService {
  constructor(private readonly shardRouter: ShardRouter) {}

  async store(input: StoreMpesaContextInput) {
    return this.shardRouter.executeOnShard(input.merchantId, async (db) => {
      return db.mpesaPaymentContext.create({
        data: {
          checkoutRequestId: input.checkoutRequestId,
          merchantId: input.merchantId,
          paymentActorId: input.actorId,
          phoneNumber: input.phoneNumber,
          amount: Math.round(input.amount * 100),
          currency: input.currency,
          riskScore: input.risk.score,
          riskRecommendation: input.risk.recommendation,
          status: "initiated",
        },
      });
    });
  }

  async updateStatus(
    merchantId: string,
    checkoutRequestId: string,
    status: string
  ) {
    return this.shardRouter.executeOnShard(merchantId, async (db) => {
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

  async getByCheckoutId(merchantId: string, checkoutRequestId: string) {
    return this.shardRouter.executeOnShard(merchantId, async (db) => {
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
