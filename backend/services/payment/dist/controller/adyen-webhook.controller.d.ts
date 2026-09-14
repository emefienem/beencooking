import { Router } from "express";
import { RefundService } from "../service/refund.service";
import { PaymentService } from "../service/payment.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
export declare class AdyenWebhookController {
    private refundService;
    private paymentService;
    private disputeService;
    private hmacKey;
    router: Router;
    constructor(refundService: RefundService, paymentService: PaymentService, disputeService: DisputeService, hmacKey: string | undefined);
    private handleWebhook;
    private dispatch;
    private handleRefundNotification;
    private verifyHmac;
}
