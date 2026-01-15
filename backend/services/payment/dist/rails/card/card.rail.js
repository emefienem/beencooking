"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CardProcessingRail = void 0;
const logger_1 = require("@shared/logger/logger");
class CardProcessingRail {
    constructor(config) {
        this.name = "Card Processing";
        this.supportedMethods = ["CARD"];
        this.supportedCurrencies = ["USD", "EUR", "GBP", "NGN", "KES", "GHS"];
        this.supportedCountries = ["US", "GB", "NG", "KE", "GH"];
        this.baseUrl = config.baseUrl;
        this.apiKey = config.apiKey;
        this.merchantAccount = config.merchantAccount;
        this.webhookSecret = config.webhookSecret;
    }
    async initialize() {
        logger_1.Logger.info("Initializing card processing rail", {
            processor: this.name,
            environment: process.env.NODE_ENV,
        });
        const health = await this.healthCheck();
        if (!health.healthy)
            throw new Error("Card processor health check failed");
        logger_1.Logger.info("Card Processing Rail initialized");
    }
    async healthCheck() {
        const start = Date.now();
        try {
            const response = await this.makeRequest("/health", "GET");
            return {
                healthy: response.status === "ok",
                latency: Date.now() - start,
                lastCheck: new Date(),
                details: { processor: this.name },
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
        if (!request.card)
            throw new Error("Card data required");
        const actor = request.paymentActor;
        logger_1.Logger.info("Authorizing card payment", {
            amount: request.amount,
            currency: request.currency,
            actorId: actor.actorId,
        });
        try {
            // const risk = await RiskScoringService.calculateRiskScore(
            //   {
            //     paymentIntentId: request.paymentIntentId,
            //     paymentActorId: actor.actorId,
            //     amount: request.amount,
            //     currency: request.currency,
            //     ipAddress: actor.ipAddress,
            //     deviceFingerprint: actor.deviceFingerprint,
            //     country: actor.country,
            //   },
            //   request.merchantId
            // );
            // if (risk.recommendation === "decline") {
            //   return {
            //     success: false,
            //     authorizationId: crypto.randomUUID(),
            //     externalId: "",
            //     status: "declined",
            //     amount: request.amount,
            //     currency: request.currency,
            //     declineCode: "high_risk",
            //     declineReason: risk.rulesTriggered.join(", "),
            //   };
            // }
            // process payment
            const payload = this.buildAuthorizationRequest(request);
            const response = await this.makeRequest("/payments", "POST", payload);
            let authResponse = this.mapAuthorizationResponse(response);
            // if risk requires review but processor approved, mark as requires_action
            // if (risk.recommendation === "review" && authResponse.success) {
            //   authResponse.status = "requires_action";
            // }
            return authResponse;
        }
        catch (error) {
            logger_1.Logger.error("Authorization failed", {
                actorId: actor.actorId,
                error: error.message,
            });
            return {
                success: false,
                authorizationId: crypto.randomUUID(),
                externalId: "",
                status: "declined",
                amount: request.amount,
                currency: request.currency,
                declineCode: "processor_error",
                declineReason: error.message,
            };
        }
    }
    async capturePayment(authId, amount) {
        const response = await this.makeRequest(`/payments/${authId}/capture`, "POST", {
            merchantAccount: this.merchantAccount,
            ...(amount && { amount: Math.round(amount * 100) }),
        });
        const value = response.amount.value / 100;
        return {
            success: true,
            captureId: response.captureId,
            externalId: response.pspReference,
            amount: value,
            currency: response.amount.currency,
            fee: this.calculateFee(value),
            netAmount: value - this.calculateFee(value),
        };
    }
    async voidPayment(authId) {
        const response = await this.makeRequest(`/payments/${authId}/void`, "POST", { merchantAccount: this.merchantAccount });
        return {
            success: true,
            voidId: response.voidId,
            externalId: response.pspReference,
        };
    }
    async refundPayment(transactionId, amount) {
        const response = await this.makeRequest(`/payments/${transactionId}/refund`, "POST", {
            merchantAccount: this.merchantAccount,
            ...(amount && {
                amount: { value: Math.round(amount * 100), currency: "USD" },
            }),
        });
        return {
            success: true,
            refundId: response.refundId,
            externalId: response.pspReference,
            amount: response.amount.value / 100,
            currency: response.amount.currency,
            status: "pending",
        };
    }
    async getPaymentStatus(externalId) {
        const response = await this.makeRequest(`/payments/${externalId}`, "GET");
        return {
            externalId,
            status: this.mapStatus(response.status),
            amount: response.amount.value / 100,
            currency: response.amount.currency,
            events: response.events || [],
        };
    }
    // async validateWebhook(payload: any, signature: string): boolean {}
    async processWebhook(payload) {
        let action;
        switch (payload.eventType) {
            case "AUTHORISATION":
                action = "update_status";
                break;
            case "CAPTURE":
                action = "capture";
                break;
            case "REFUND":
                action = "refund";
                break;
            case "CANCELLATION":
                action = "void";
                break;
            default:
                action = undefined;
        }
        return {
            eventType: payload.eventType,
            externalId: payload.pspReference,
            processed: !!action,
            action,
            data: payload,
        };
    }
    /** -------------------------- INTERNAL HELPERS -------------------------- */
    buildAuthorizationRequest(request) {
        const actor = request.paymentActor;
        return {
            merchantAccount: this.merchantAccount,
            amount: {
                value: Math.round(request.amount * 100),
                currency: request.currency,
            },
            paymentMethod: {
                type: "scheme",
                encryptedCardNumber: request.card.token,
                holderName: request.billing?.name,
            },
            shopperReference: actor.actorId,
            shopperIP: actor.ipAddress,
            deviceFingerprint: actor.deviceFingerprint,
            riskData: {
                score: actor.riskScore,
                level: actor.riskLevel,
            },
            billingAddress: request.billing && {
                street: request.billing.address.line1,
                city: request.billing.address.city,
                postalCode: request.billing.address.postalCode,
                country: request.billing.address.country,
            },
            metadata: { actorId: actor.actorId },
            ...(request.card?.threeDSecure && {
                mpiData: {
                    cavv: request.card.threeDSecure.authenticationValue,
                    eci: request.card.threeDSecure.eci,
                    directoryResponse: "Y",
                },
            }),
        };
    }
    mapAuthorizationResponse(response) {
        const requiresAction = response.resultCode === "RedirectShopper" ||
            response.resultCode === "ChallengeShopper";
        return {
            success: response.resultCode === "Authorised",
            authorizationId: response.pspReference,
            externalId: response.pspReference,
            status: this.mapResultCode(response.resultCode),
            amount: response.amount.value / 100,
            currency: response.amount.currency,
            requiresAction,
            actionUrl: response.action?.url,
            actionType: requiresAction ? "3ds" : undefined,
            declineCode: response.refusalReasonCode,
            declineReason: response.refusalReason,
        };
    }
    mapResultCode(code) {
        if (code === "Authorised")
            return "authorized";
        if (code === "Refused" || code === "Cancelled")
            return "declined";
        if (code === "RedirectShopper" || code === "ChallengeShopper")
            return "requires_action";
        return "processing";
    }
    mapStatus(status) {
        if (status === "Authorised")
            return "authorized";
        if (status === "Captured")
            return "captured";
        if (status === "Cancelled")
            return "voided";
        if (status === "Refunded")
            return "refunded";
        return "failed";
    }
    calculateFee(amount) {
        return amount * 0.029 + 0.3;
    }
    async makeRequest(endpoint, method, body) {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            method,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${this.apiKey}`,
            },
            ...(body && { body: JSON.stringify(body) }),
            signal: AbortSignal.timeout(30000),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || "Processor error");
        }
        return response.json();
    }
}
exports.CardProcessingRail = CardProcessingRail;
