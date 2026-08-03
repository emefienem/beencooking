import { Request, Response, Router } from "express";
import { ShardRouter } from "@shared/database/shard-router";
export declare class AnalyticsController {
    private shardRouter;
    router: Router;
    constructor(shardRouter: ShardRouter);
    private initializeRoutes;
    private getMerchantTransactions;
    private getMerchantTransactionsHandler;
    private getTransactionEvents;
    private getTransactionEventsHandler;
    private getMerchantAnalytics;
    private getTransactionVolume;
    private getRevenueBreakdown;
    private getRiskAnalytics;
    getSavingsStats(req: Request, res: Response): Promise<void>;
}
