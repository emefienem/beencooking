import { ShardRouter } from "../database/shard-router";
interface AdjustBalanceOptions {
    hold?: boolean;
    reason?: string;
    metadata?: any;
}
export declare class BalanceHelper {
    shardRouter: ShardRouter;
    constructor(shardRouter: ShardRouter);
    /**
     * Adjust merchant balance using an existing transaction (no nested $transaction)
     */
    adjustBalanceOnTx(tx: any, merchantUserId: string, balanceField: string, amount: number, options?: AdjustBalanceOptions): Promise<{
        oldBalance: number;
        newBalance: number;
        oldHeldBalance: number;
        newHeldBalance: number;
    }>;
}
export {};
//# sourceMappingURL=balance.helper.d.ts.map