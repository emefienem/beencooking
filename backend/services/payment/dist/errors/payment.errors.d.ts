export declare class IdempotencyInProgressError extends Error {
    constructor();
}
export declare class IdempotencyConflictError extends Error {
    constructor();
}
export declare class ProcessorError extends Error {
    constructor(message: string);
}
