type Handler = (payload: any) => Promise<void>;
/**
 * DOMAIN EVENT BUS
 * Decouples services via events
 */
export declare class DomainEvents {
    private static handlers;
    /** register event handler*/
    static on(event: string, handler: Handler): void;
    /** emit domain event */
    static emit(event: string, payload: any): Promise<void>;
    /** clear all handlers (for testing) */
    static clear(): void;
}
export {};
//# sourceMappingURL=domain.events.d.ts.map