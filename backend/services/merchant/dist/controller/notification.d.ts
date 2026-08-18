import { Router } from "express";
import { NotificationService } from "../service/notification.service";
export declare class NotificationController {
    private notificationService;
    router: Router;
    constructor(notificationService: NotificationService);
    private list;
    private unreadCount;
    private markRead;
    private markAllRead;
}
