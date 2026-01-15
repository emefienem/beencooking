export declare class WebhookSigner {
    static sign(payload: string, secret: string, timestamp: number): string;
    static verify(payload: string, timestamp: number, signature: string, secret: string, tolerance?: number): boolean;
}
//# sourceMappingURL=webhook.signer.d.ts.map