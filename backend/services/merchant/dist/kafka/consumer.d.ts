import { ShardRouter } from "@shared/database/shard-router";
import { NotificationService } from "../service/notification.service";
export declare class NotificationEventConsumer {
    private shardRouter;
    private notificationService;
    private kafka;
    private consumer;
    private connected;
    constructor(shardRouter: ShardRouter, notificationService: NotificationService);
    connect(): Promise<boolean>;
    disconnect(): Promise<void>;
    subscribeToEvents(): Promise<void>;
    private handleMessage;
    private routeEvent;
    private notify;
}
