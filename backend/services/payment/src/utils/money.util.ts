// backend/services/payment/src/utils/money.util.ts
export class Money {
  constructor(
    public readonly amountInCents: number,
    public readonly currency: string
  ) {
    if (!Number.isInteger(amountInCents) || amountInCents < 0) {
      throw new Error("Invalid money amount");
    }
  }
}
