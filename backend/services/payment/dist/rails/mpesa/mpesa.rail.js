"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MPesaRail = void 0;
const logger_1 = require("@shared/logger/logger");
const mpesa_context_1 = require("./mpesa.context");
class MPesaRail {
    constructor(config, shardRouter) {
        this.shardRouter = shardRouter;
        this.name = "M-Pesa";
        this.supportedMethods = ["WALLET"];
        this.supportedCurrencies = ["KES"];
        this.supportedCountries = ["KE"];
        this.consumerKey = config.consumerKey;
        this.consumerSecret = config.consumerSecret;
        this.shortCode = config.shortCode;
        this.passkey = config.passkey;
        this.callbackUrl = config.callbackUrl;
        this.baseUrl = config.sandbox
            ? "https://sandbox.safaricom.co.ke"
            : "https://api.safaricom.co.ke";
        this.mpesaContextService = new mpesa_context_1.MpesaContextService(shardRouter);
    }
    async initialize() {
        logger_1.Logger.info("Initializing M-Pesa Rail");
        await this.authenticate();
        logger_1.Logger.info("M-Pesa Rail initialized");
    }
    async healthCheck() {
        const start = Date.now();
        try {
            await this.authenticate();
            return {
                healthy: true,
                latency: Date.now() - start,
                lastCheck: new Date(),
            };
        }
        catch (error) {
            return {
                healthy: false,
                latency: Date.now() - start,
                lastCheck: new Date(),
                details: { error: error.message },
            };
        }
    }
    async authorizePayment(request) {
        if (!request.mobile) {
            throw new Error("Mobile number required for M-Pesa payment");
        }
        const actor = request.paymentActor;
        const merchantId = request.merchantId;
        logger_1.Logger.info("Initiating M-Pesa STK Push", {
            actorId: actor.actorId,
            amount: request.amount,
            phone: this.maskPhone(request.mobile.phoneNumber),
        });
        try {
            /** ---------------- STK PUSH ---------------- */
            const timestamp = this.getTimestamp();
            const password = Buffer.from(`${this.shortCode}${this.passkey}${timestamp}`).toString("base64");
            const response = await this.makeRequest("/mpesa/stkpush/v1/processrequest", {
                BusinessShortCode: this.shortCode,
                Password: password,
                Timestamp: timestamp,
                TransactionType: "CustomerPayBillOnline",
                Amount: Math.round(request.amount),
                PartyA: request.mobile.phoneNumber,
                PartyB: this.shortCode,
                PhoneNumber: request.mobile.phoneNumber,
                CallBackURL: this.callbackUrl,
                AccountReference: request.metadata?.reference || "Payment",
                TransactionDesc: request.metadata?.description || "Payment",
            });
            await this.mpesaContextService.store({
                checkoutRequestId: response.CheckoutRequestID,
                merchantId,
                actorId: actor.actorId,
                phoneNumber: request.mobile.phoneNumber,
                amount: request.amount,
                currency: request.currency,
            });
            return {
                success: true,
                authorizationId: response.CheckoutRequestID,
                externalId: response.MerchantRequestID,
                status: "processing",
                amount: request.amount,
                currency: "KES",
                requiresAction: true,
                actionType: "pin",
                metadata: {
                    message: "Customer will receive STK Push prompt",
                    checkoutRequestId: response.CheckoutRequestID,
                    risk: {
                        score: 0,
                        level: "",
                        recommendation: "",
                    },
                },
            };
        }
        catch (error) {
            logger_1.Logger.error("M-Pesa STK Push failed", {
                actorId: actor.actorId,
                error: error.message,
            });
            return {
                success: false,
                authorizationId: crypto.randomUUID(),
                externalId: "",
                status: "declined",
                amount: request.amount,
                currency: "KES",
                declineCode: "processor_error",
                declineReason: error.message,
            };
        }
    }
    async capturePayment(authId, amount) {
        try {
            const timestamp = this.getTimestamp();
            const password = Buffer.from(`${this.shortCode}${this.passkey}${timestamp}`).toString("base64");
            const response = await this.makeRequest("/mpesa/stkpushquery/v1/query", {
                BusinessShortCode: this.shortCode,
                Password: password,
                Timestamp: timestamp,
                CheckoutRequestID: authId,
            });
            if (response.ResultCode !== "0")
                throw new Error(`M-Pesa payment failed: ${response.ResultDesc}`);
            return {
                success: true,
                captureId: authId,
                externalId: response.MpesaReceiptNumber,
                amount: amount || 0,
                currency: "KES",
                fee: this.calculateMPesaFee(amount || 0),
                netAmount: (amount || 0) - this.calculateMPesaFee(amount || 0),
            };
        }
        catch (error) {
            logger_1.Logger.error("M-Pesa capture query failed", { error: error.message });
            throw error;
        }
    }
    async voidPayment(authId) {
        throw new Error("M-Pesa payments cannot be voided - customer must deny STK Push");
    }
    async refundPayment(transactionId, amount) {
        try {
            const response = await this.makeRequest("/mpesa/b2c/v1/paymentrequest", {
                InitiatorName: process.env.MPESA_INITIATOR_NAME,
                SecurityCredential: process.env.MPESA_SECURITY_CREDENTIAL,
                CommandID: "BusinessPayment",
                Amount: amount,
                PartyA: this.shortCode,
                PartyB: "", // Customer phone from original transaction
                Remarks: `Refund for ${transactionId}`,
                QueueTimeOutURL: `${this.callbackUrl}/timeout`,
                ResultURL: this.callbackUrl,
                Occasion: "Refund",
            });
            return {
                success: true,
                refundId: response.ConversationID,
                externalId: response.OriginatorConversationID,
                amount: amount || 0,
                currency: "KES",
                status: "pending",
            };
        }
        catch (error) {
            logger_1.Logger.error("M-Pesa refund failed", { error: error.message });
            throw error;
        }
    }
    async getPaymentStatus(externalId) {
        const timestamp = this.getTimestamp();
        const password = Buffer.from(`${this.shortCode}${this.passkey}${timestamp}`).toString("base64");
        const response = await this.makeRequest("/mpesa/stkpushquery/v1/query", {
            BusinessShortCode: this.shortCode,
            Password: password,
            Timestamp: timestamp,
            CheckoutRequestID: externalId,
        });
        return {
            externalId,
            status: response.ResultCode === "0" ? "captured" : "failed",
            amount: 0,
            currency: "KES",
            events: [],
        };
    }
    // validateWebhook(payload: any, signature: string): boolean {
    //   return true;
    // }
    async processWebhook(payload) {
        const callback = payload.Body?.stkCallback;
        const success = callback?.ResultCode === 0;
        return {
            eventType: success ? "payment.succeeded" : "payment.failed",
            externalId: callback?.CheckoutRequestID,
            processed: true,
            action: success ? "capture" : "void",
            data: payload,
        };
    }
    async authenticate() {
        if (this.accessToken && this.tokenExpiry && new Date() < this.tokenExpiry)
            return;
        const auth = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString("base64");
        const response = await fetch(`${this.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${auth}` } });
        const data = await response.json();
        this.accessToken = data.access_token;
        this.tokenExpiry = new Date(Date.now() + data.expires_in * 1000);
    }
    async makeRequest(endpoint, body) {
        await this.authenticate();
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${this.accessToken}`,
            },
            body: JSON.stringify(body),
        });
        const data = await response.json();
        if (data.ResponseCode !== "0" && data.ResultCode !== "0")
            throw new Error(data.ResponseDescription || data.ResultDesc || "M-Pesa request failed");
        return data;
    }
    getTimestamp() {
        const now = new Date();
        return (now.getFullYear() +
            String(now.getMonth() + 1).padStart(2, "0") +
            String(now.getDate()).padStart(2, "0") +
            String(now.getHours()).padStart(2, "0") +
            String(now.getMinutes()).padStart(2, "0") +
            String(now.getSeconds()).padStart(2, "0"));
    }
    calculateMPesaFee(amount) {
        if (amount <= 100)
            return 0;
        if (amount <= 500)
            return 7;
        if (amount <= 1000)
            return 13;
        if (amount <= 2500)
            return 23;
        if (amount <= 5000)
            return 33;
        if (amount <= 10000)
            return 53;
        return 53 + Math.floor((amount - 10000) / 10000) * 53;
    }
    maskPhone(phone) {
        return phone.substring(0, 6) + "****" + phone.substring(phone.length - 2);
    }
}
exports.MPesaRail = MPesaRail;
