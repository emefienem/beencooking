// backend/services/payment/src/errors/payment.error.ts
export class IdempotencyInProgressError extends Error {
  constructor() {
    super("Request with this idempotency key is still processing");
    this.name = "IdempotencyInProgressError";
  }
}

export class IdempotencyConflictError extends Error {
  constructor() {
    super("Idempotency key reused with different request payload");
    this.name = "IdempotencyConflictError";
  }
}

export class ProcessorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProcessorError";
  }
}
