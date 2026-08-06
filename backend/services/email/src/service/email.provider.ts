// backend/services/email/src/service/email.provider.ts
import { Resend } from "resend";

export interface SendEmailParams {
  to: string;
  from: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  success: boolean;
  providerMessageId?: string;
  error?: string;
}

export interface EmailProvider {
  send(params: SendEmailParams): Promise<SendEmailResult>;
}

// ==================== RESEND ADAPTER ====================
export class ResendEmailProvider implements EmailProvider {
  private client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  async send(params: SendEmailParams): Promise<SendEmailResult> {
    try {
      const result = await this.client.emails.send({
        to: params.to,
        from: params.from,
        subject: params.subject,
        html: params.html,
        text: params.text,
        replyTo: params.replyTo,
      });

      if (result.error) {
        return { success: false, error: result.error.message };
      }

      return { success: true, providerMessageId: result.data?.id };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }
}
