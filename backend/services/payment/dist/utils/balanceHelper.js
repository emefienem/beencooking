"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BalanceHelper = void 0;
const library_1 = require("@shared/generated/prisma/runtime/library");
class BalanceHelper {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    /**
     * Adjust merchant balance using an existing transaction (no nested $transaction)
     */
    async adjustBalanceOnTx(tx, merchantUserId, balanceField, amount, options) {
        const merchant = await tx.merchant.findUnique({
            where: { userId: merchantUserId },
            select: { id: true, [balanceField]: true, heldBalance: true },
        });
        if (!merchant)
            throw new Error("Merchant not found");
        const merchantId = merchant.id;
        const oldBalance = parseFloat(merchant[balanceField].toString());
        const oldHeldBalance = parseFloat(merchant.heldBalance.toString());
        if (oldBalance < amount) {
            throw new Error("Insufficient balance to complete operation");
        }
        let newBalance = oldBalance - amount;
        let newHeldBalance = oldHeldBalance;
        if (options?.hold)
            newHeldBalance += amount;
        // Update balances
        await tx.merchant.update({
            where: { id: merchantId },
            data: {
                [balanceField]: new library_1.Decimal(newBalance),
                heldBalance: new library_1.Decimal(newHeldBalance),
            },
        });
        // Log balance change
        await tx.balanceLog.create({
            data: {
                merchantId: merchantId,
                amount: new library_1.Decimal(-amount),
                balanceBefore: new library_1.Decimal(oldBalance),
                balanceAfter: new library_1.Decimal(newBalance),
                environment: balanceField.includes("live") ? "LIVE" : "TEST",
                reason: options?.reason || "BALANCE_ADJUSTMENT",
                metadata: options?.metadata || {},
            },
        });
        return { oldBalance, newBalance, oldHeldBalance, newHeldBalance };
    }
}
exports.BalanceHelper = BalanceHelper;
