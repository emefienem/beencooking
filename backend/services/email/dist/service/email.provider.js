"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResendEmailProvider = void 0;
// backend/services/email/src/service/email.provider.ts
const resend_1 = require("resend");
// ==================== RESEND ADAPTER ====================
class ResendEmailProvider {
    constructor(apiKey) {
        this.client = new resend_1.Resend(apiKey);
    }
    async send(params) {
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
        }
        catch (err) {
            return { success: false, error: err.message };
        }
    }
}
exports.ResendEmailProvider = ResendEmailProvider;
