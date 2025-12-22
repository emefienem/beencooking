// backend/services/webhook/src/types/webhook.types.ts
import { WebhookStatus } from "@shared/generated/prisma";

export interface WebhookEvent {
  event: string;
  data: any;
  merchantId: string;
  transactionId?: string;
}

export interface WebhookUpdateData {
  status: WebhookStatus;
  attempts: number;
  lastAttemptAt: Date;
  nextRetryAt?: Date;
  errorMessage: string;
}
