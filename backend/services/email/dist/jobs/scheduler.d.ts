import { ShardRouter } from "@shared/database/shard-router";
import { EmailService } from "src/service/email.service";
export declare class EmailJobScheduler {
    private emailService;
    private shardRouter;
    constructor(shardRouter: ShardRouter, emailService: EmailService);
    start(): void;
    private cleanupOldEmailLogs;
    stop(): void;
}
