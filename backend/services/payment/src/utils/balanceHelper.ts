import type { ShardRouter } from "@shared/database/shard-router";
import { Decimal } from "@shared/generated/prisma/runtime/library";

interface AdjustBalanceOptions {
  hold?: boolean; // true if funds are being held (dispute)
  reason?: string;
  metadata?: any;
}

export class BalanceHelper {
  shardRouter: ShardRouter;

  constructor(shardRouter: ShardRouter) {
    this.shardRouter = shardRouter;
  }

  /**
   * Atomically validate and adjust merchant balance
   */
  // async validateAndAdjust(
  //   tx: any,
  //   merchantUserId: string,
  //   merchantId: string,
  //   balanceField: string,
  //   amount: number,
  //   options?: AdjustBalanceOptions
  // ) {
  //   const db = this.shardRouter.getShard(merchantUserId);
  //   if (!db) throw new Error("Shard not found");

  //   return db.$transaction(async (tx) => {
  //     const merchant = await tx.merchant.findUnique({
  //       where: { id: merchantId },
  //       select: { [balanceField]: true, heldBalance: true },
  //     });

  //     if (!merchant) throw new Error("Merchant not found");

  //     const availableBalance = parseFloat(merchant[balanceField].toString());
  //     if (availableBalance < amount) {
  //       throw new Error("Insufficient balance to complete operation");
  //     }

  //     const oldBalance = availableBalance;
  //     const oldHeldBalance = parseFloat(merchant.heldBalance.toString());

  //     let newBalance = oldBalance - amount;
  //     let newHeldBalance = oldHeldBalance;

  //     if (options?.hold) {
  //       newHeldBalance += amount;
  //     }

  //     // Update balances
  //     await tx.merchant.update({
  //       where: { userId: merchantUserId },
  //       data: {
  //         [balanceField]: new Decimal(newBalance),
  //         heldBalance: new Decimal(newHeldBalance),
  //       },
  //     });

  //     // Log balance change
  //     await tx.balanceLog.create({
  //       data: {
  //         merchantId: merchantUserId,
  //         amount: new Decimal(-amount),
  //         balanceBefore: new Decimal(oldBalance),
  //         balanceAfter: new Decimal(newBalance),
  //         environment: balanceField.includes("live") ? "LIVE" : "TEST",
  //         reason: options?.reason || "BALANCE_ADJUSTMENT",
  //         metadata: options?.metadata || {},
  //       },
  //     });

  //     return {
  //       oldBalance,
  //       newBalance,
  //       oldHeldBalance,
  //       newHeldBalance,
  //     };
  //   });
  // }

  /**
   * Adjust merchant balance using an existing transaction (no nested $transaction)
   */
  async adjustBalanceOnTx(
    tx: any,
    merchantUserId: string,
    balanceField: string,
    amount: number,
    options?: AdjustBalanceOptions
  ) {
    const merchant = await tx.merchant.findUnique({
      where: { userId: merchantUserId },
      select: { id: true, [balanceField]: true, heldBalance: true },
    });

    if (!merchant) throw new Error("Merchant not found");

    const merchantId = merchant.id;
    const oldBalance = parseFloat(merchant[balanceField].toString());
    const oldHeldBalance = parseFloat(merchant.heldBalance.toString());

    if (oldBalance < amount) {
      throw new Error("Insufficient balance to complete operation");
    }

    let newBalance = oldBalance - amount;
    let newHeldBalance = oldHeldBalance;

    if (options?.hold) newHeldBalance += amount;

    // Update balances
    await tx.merchant.update({
      where: { id: merchantId },
      data: {
        [balanceField]: new Decimal(newBalance),
        heldBalance: new Decimal(newHeldBalance),
      },
    });

    // Log balance change
    await tx.balanceLog.create({
      data: {
        merchantId: merchantId,
        amount: new Decimal(-amount),
        balanceBefore: new Decimal(oldBalance),
        balanceAfter: new Decimal(newBalance),
        environment: balanceField.includes("live") ? "LIVE" : "TEST",
        reason: options?.reason || "BALANCE_ADJUSTMENT",
        metadata: options?.metadata || {},
      },
    });

    return { oldBalance, newBalance, oldHeldBalance, newHeldBalance };
  }
}
