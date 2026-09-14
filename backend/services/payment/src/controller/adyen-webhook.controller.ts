// backend/services/payment/src/controller/adyen-webhook.controller.ts
import { Router, Request, Response } from "express";
import crypto from "crypto";
import { Logger } from "@shared/logger/logger";
import { PaymentProvider } from "@shared/generated/prisma";
import { RefundService } from "../service/refund.service";
import { PaymentService } from "../service/payment.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { getAdyenChargebackReasonLabel } from "@shared/domain/payments/providers/types";

interface AdyenNotificationItem {
  NotificationRequestItem: {
    eventCode: string; // "AUTHORISATION" | "REFUND" | "CANCELLATION" | ...
    success: "true" | "false";
    pspReference: string;
    originalReference?: string; // present on REFUND — the original payment's pspReference
    merchantReference?: string;
    merchantAccountCode: string;
    amount?: { value: number; currency: string };
    additionalData?: Record<string, string>;
  };
}

interface AdyenNotificationRequest {
  live: "true" | "false";
  notificationItems: AdyenNotificationItem[];
}

export class AdyenWebhookController {
  public router: Router;

  constructor(
    private refundService: RefundService,
    private paymentService: PaymentService,
    private disputeService: DisputeService,
    private hmacKey: string | undefined,
  ) {
    this.router = Router();
    this.router.post("/", this.handleWebhook.bind(this));
  }

  private async handleWebhook(req: Request, res: Response) {
    const body = req.body as AdyenNotificationRequest;

    if (!body?.notificationItems?.length) {
      Logger.warn("Adyen webhook received with no notificationItems");
      return res.status(400).send("Invalid payload");
    }

    const isProduction = process.env.NODE_ENV === "production";
    if (isProduction && !this.hmacKey) {
      Logger.error(
        "Adyen webhook received in production with no HMAC key configured — rejecting all notifications",
      );
      return res.status(500).send("Webhook not configured");
    }

    for (const item of body.notificationItems) {
      const notification = item.NotificationRequestItem;

      if (this.hmacKey && !this.verifyHmac(notification)) {
        Logger.error(
          "Adyen webhook HMAC verification failed — rejecting item",
          {
            pspReference: notification.pspReference,
            eventCode: notification.eventCode,
          },
        );
        continue;
      }

      try {
        await this.dispatch(notification);
      } catch (err: any) {
        Logger.error("Adyen webhook item handling failed", {
          error: err.message,
          eventCode: notification.eventCode,
          pspReference: notification.pspReference,
        });
      }
    }

    return res.status(200).send("[accepted]");
  }

  private async dispatch(
    notification: AdyenNotificationItem["NotificationRequestItem"],
  ) {
    switch (notification.eventCode) {
      case "REFUND":
        await this.handleRefundNotification(notification);
        break;
      case "AUTHORISATION":
        await this.paymentService.handleAdyenAuthorisationWebhook({
          merchantReference: (notification as any).merchantReference,
          pspReference: notification.pspReference,
          success: notification.success === "true",
          refusalReason: notification.additionalData?.refusalReason,
          adyenEventId: notification.pspReference,
        });
        break;
      case "CANCELLATION":
        // Confirms (or denies) a cancel request made via cancelPendingCharge.
        // Currently logged only — no further state change happens here,
        // since the local PaymentIntent was already optimistically marked
        // CANCELLED at request time (see PaymentService.cancelPaymentIntent).
        // If notification.success === "false" here, that means Adyen
        // rejected the cancellation (e.g. the payment had already been
        // authorised) and funds may have moved despite our local state
        // saying CANCELLED — this is the exact reconciliation gap flagged
        // in cancelPendingCharge's caller. Not resolved automatically.
        Logger.info("Adyen CANCELLATION notification received", {
          pspReference: notification.pspReference,
          success: notification.success,
        });
        break;
      case "CHARGEBACK":
        const rawReasonCode = notification.additionalData?.chargebackReasonCode;
        await this.disputeService.createDisputeFromAdyenEvent({
          originalPspReference:
            notification.originalReference ?? notification.pspReference,
          chargebackPspReference: notification.pspReference,
          amount: (notification.amount?.value ?? 0) / 100,
          currency: notification.amount?.currency ?? "EUR",
          reasonCode: getAdyenChargebackReasonLabel(rawReasonCode),
        });
        break;
      case "CHARGEBACK_REVERSED":
        await this.disputeService.resolveDisputeFromAdyenEvent({
          originalChargebackPspReference:
            notification.originalReference ?? notification.pspReference,
          outcome: "MERCHANT_WON",
        });
        break;
      case "SECOND_CHARGEBACK":
        await this.disputeService.resolveDisputeFromAdyenEvent({
          originalChargebackPspReference:
            notification.originalReference ?? notification.pspReference,
          outcome: "CUSTOMER_WON",
        });
        break;
      case "NOTIFICATION_OF_CHARGEBACK":
        // pre-warning only — Adyen gives merchants a short window to
        // proactively refund before a real chargeback lands. No dispute
        // row is created yet; informational only.
        Logger.info(
          "Adyen chargeback pre-warning received (no dispute created)",
          { pspReference: notification.pspReference },
        );
        break;
      default:
        Logger.info("Unhandled Adyen webhook event", {
          eventCode: notification.eventCode,
        });
    }
  }

  private async handleRefundNotification(
    notification: AdyenNotificationItem["NotificationRequestItem"],
  ) {
    await this.refundService.finalizeRefund({
      provider: PaymentProvider.ADYEN,
      providerRefundId: notification.pspReference,
      succeeded: notification.success === "true",
      providerEventId: notification.pspReference,
    });
  }

  private verifyHmac(
    notification: AdyenNotificationItem["NotificationRequestItem"],
  ): boolean {
    if (!this.hmacKey) return false;

    const signature = notification.additionalData?.hmacSignature;
    if (!signature) return false;

    const fields = [
      notification.pspReference ?? "",
      notification.originalReference ?? "",
      notification.merchantAccountCode ?? "",
      (notification as any).merchantReference ?? "",
      notification.amount?.value?.toString() ?? "",
      notification.amount?.currency ?? "",
      notification.eventCode ?? "",
      notification.success ?? "",
    ];

    const signingString = fields.join(":");

    const keyBuffer = Buffer.from(this.hmacKey, "hex");
    const computed = crypto
      .createHmac("sha256", keyBuffer)
      .update(signingString, "utf8")
      .digest("base64");

    const expected = Buffer.from(signature);
    const actual = Buffer.from(computed);

    // constant-time comparison — timingSafeEqual throws if lengths differ,
    // so guard that first rather than letting a length mismatch become an
    // unhandled exception on every mismatched signature.
    if (expected.length !== actual.length) return false;

    return crypto.timingSafeEqual(expected, actual);
  }
}
