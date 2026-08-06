import { ShardRouter } from "@shared/database/shard-router";
import { EmailService } from "src/service/email.service";
export declare class EmailEventConsumer {
    private shardRouter;
    private emailService;
    private kafka;
    private consumer;
    private connected;
    constructor(shardRouter: ShardRouter, emailService: EmailService);
    connect(): Promise<boolean>;
    disconnect(): Promise<void>;
    subscribeToEvents(): Promise<void>;
    private handleMessage;
    private routeEvent;
    private resolveMerchantContact;
    private handleSignUp;
    private handleUserLogin;
    private handlePasswordResetRequested;
    private handlePasswordChanged;
    private handleTwoFactorToggled;
    private handlePaymentSucceeded;
    private handlePaymentFailed;
    private handleRefundCreated;
    private handleDisputeCreated;
    private handleDisputeResolved;
    private handleSupportTicketCreated;
}
