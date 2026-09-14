-- CreateTable
CREATE TABLE "adyen_emergency_refunds" (
    "id" TEXT NOT NULL,
    "payment_intent_id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "psp_reference" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL,
    "refund_success" BOOLEAN NOT NULL,
    "provider_refund_id" TEXT,
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "adyen_emergency_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "adyen_emergency_refunds_merchant_id_idx" ON "adyen_emergency_refunds"("merchant_id");

-- CreateIndex
CREATE INDEX "adyen_emergency_refunds_payment_intent_id_idx" ON "adyen_emergency_refunds"("payment_intent_id");

-- CreateIndex
CREATE INDEX "adyen_emergency_refunds_created_at_idx" ON "adyen_emergency_refunds"("created_at");
