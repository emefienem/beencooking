// backend/services/payment/src/risk/ipreputation.ts
export class IPReputationService {
  private static IPQS_KEY = process.env.IPQS_API_KEY!;
  private static ABUSE_KEY = process.env.ABUSEIPDB_API_KEY!;

  static async checkIP(ip: string) {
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

  private static async checkIPQS(ip: string) {
    const res = await fetch(
      `https://ipqualityscore.com/api/json/ip/${this.IPQS_KEY}/${ip}`
    );
    return res.json();
  }

  private static async checkAbuseIPDB(ip: string) {
    const res = await fetch(
      `https://api.abuseipdb.com/api/v2/check?ipAddress=${ip}`,
      {
        headers: {
          Key: this.ABUSE_KEY,
          Accept: "application/json",
        },
      }
    );
    const data = await res.json();
    return {
      confidence: data?.data?.abuseConfidenceScore ?? 0,
    };
  }
}
