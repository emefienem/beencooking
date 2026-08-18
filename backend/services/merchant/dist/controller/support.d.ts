import { Router } from "express";
import { SupportService } from "../service/support.service";
export declare class SupportController {
    private supportService;
    router: Router;
    constructor(supportService: SupportService);
    private initializeRoutes;
    private createTicket;
}
