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
export declare class ResendEmailProvider implements EmailProvider {
    private client;
    constructor(apiKey: string);
    send(params: SendEmailParams): Promise<SendEmailResult>;
}
//# sourceMappingURL=email.provider.d.ts.map