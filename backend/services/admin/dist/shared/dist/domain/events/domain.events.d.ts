type Handler = (payload: any) => Promise<void>;
export declare class DomainEvents {
    private static handlers;
    private static publisher;
    private static subscriber;
    private static connectPromise;
    private static subscribedChannels;
    private static ensureConnected;
    static on(event: string, handler: Handler): void;
    private static subscribeToChannelOnce;
    static emit(event: string, payload: any): Promise<void>;
    private static dispatchLocal;
    private static safeParse;
    static clear(): void;
    /** Call on graceful shutdown. */
    static disconnect(): Promise<void>;
}
export {};
//# sourceMappingURL=domain.events.d.ts.map