-- CreateEnum
CREATE TYPE "RevenueLedgerEntryType" AS ENUM ('PAYMENT_FEE', 'REFUND_FEE_REVERSAL', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "RevenueLedgerStatus" AS ENUM ('PENDING', 'POSTED', 'REVERSED');

-- CreateTable
CREATE TABLE "revenue_ledger_entries" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "payment_intent_id" TEXT,
    "environment" "Environment" NOT NULL,
    "currency" "Currency" NOT NULL,
    "gross_amount" DECIMAL(18,2) NOT NULL,
    "fee_amount" DECIMAL(18,2) NOT NULL,
    "net_amount" DECIMAL(18,2) NOT NULL,
    "entry_type" "RevenueLedgerEntryType" NOT NULL,
    "status" "RevenueLedgerStatus" NOT NULL DEFAULT 'POSTED',
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalized_at" TIMESTAMP(3),
    "metadata" JSONB,

    CONSTRAINT "revenue_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "revenue_ledger_entries_idempotency_key_key" ON "revenue_ledger_entries"("idempotency_key");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_merchant_id_created_at_idx" ON "revenue_ledger_entries"("merchant_id", "created_at");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_transaction_id_idx" ON "revenue_ledger_entries"("transaction_id");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_payment_intent_id_idx" ON "revenue_ledger_entries"("payment_intent_id");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_environment_created_at_idx" ON "revenue_ledger_entries"("environment", "created_at");
