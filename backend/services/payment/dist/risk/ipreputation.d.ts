export declare class IPReputationService {
    private static IPQS_KEY;
    private static ABUSE_KEY;
    static checkIP(ip: string): Promise<{
        isProxy: any;
        isVPN: any;
        isTor: any;
        isDatacenter: any;
        fraudScore: any;
        abuseConfidence: any;
    }>;
    private static checkIPQS;
    private static checkAbuseIPDB;
}
