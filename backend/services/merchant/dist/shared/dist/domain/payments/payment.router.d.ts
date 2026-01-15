/** ROUTES PAYMENTS TO CORRECT RAILS BASED ON MERCHANT MODE */
export declare class PaymentRouter {
    /** determine which payment rail to use */
    static route(merchant: any): "REAL_RAILS" | "LIMITED_REAL_RAILS" | "SIMULATED";
    /**
     * Check if should use simulation
     */
    static shouldSimulate(merchant: any): boolean;
}
//# sourceMappingURL=payment.router.d.ts.map