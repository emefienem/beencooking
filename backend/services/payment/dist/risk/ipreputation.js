"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IPReputationService = void 0;
// backend/services/payment/src/risk/ipreputation.ts
class IPReputationService {
    static async checkIP(ip) {
        const [ipqs, abuse] = await Promise.all([
            this.checkIPQS(ip),
            this.checkAbuseIPDB(ip),
        ]);
        return {
            isProxy: ipqs?.proxy || false,
            isVPN: ipqs?.vpn || false,
            isTor: ipqs?.tor || false,
            isDatacenter: ipqs?.host || false,
            fraudScore: ipqs?.fraud_score ?? 0,
            abuseConfidence: abuse?.confidence ?? 0,
        };
    }
    static async checkIPQS(ip) {
        const res = await fetch(`https://ipqualityscore.com/api/json/ip/${this.IPQS_KEY}/${ip}`);
        return res.json();
    }
    static async checkAbuseIPDB(ip) {
        const res = await fetch(`https://api.abuseipdb.com/api/v2/check?ipAddress=${ip}`, {
            headers: {
                Key: this.ABUSE_KEY,
                Accept: "application/json",
            },
        });
        const data = await res.json();
        return {
            confidence: data?.data?.abuseConfidenceScore ?? 0,
        };
    }
}
exports.IPReputationService = IPReputationService;
IPReputationService.IPQS_KEY = process.env.IPQS_API_KEY;
IPReputationService.ABUSE_KEY = process.env.ABUSEIPDB_API_KEY;
