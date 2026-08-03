/*
  Warnings:

  - The values [REFUND_FEE_REVERSAL] on the enum `RevenueLedgerEntryType` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'RETRYING');

-- CreateEnum
CREATE TYPE "EmailCategory" AS ENUM ('TRANSACTIONAL', 'SECURITY', 'ACCOUNT');

-- CreateEnum
CREATE TYPE "EmailRecipientType" AS ENUM ('MERCHANT', 'CUSTOMER', 'ADMIN');

-- AlterEnum
BEGIN;
CREATE TYPE "RevenueLedgerEntryType_new" AS ENUM ('PAYMENT_FEE', 'ADJUSTMENT');
ALTER TABLE "revenue_ledger_entries" ALTER COLUMN "entry_type" TYPE "RevenueLedgerEntryType_new" USING ("entry_type"::text::"RevenueLedgerEntryType_new");
ALTER TYPE "RevenueLedgerEntryType" RENAME TO "RevenueLedgerEntryType_old";
ALTER TYPE "RevenueLedgerEntryType_new" RENAME TO "RevenueLedgerEntryType";
DROP TYPE "public"."RevenueLedgerEntryType_old";
COMMIT;

-- CreateTable
CREATE TABLE "email_logs" (
    "id" TEXT NOT NULL,
    "recipient_email" TEXT NOT NULL,
    "recipient_type" "EmailRecipientType" NOT NULL,
    "merchant_id" TEXT,
    "user_id" TEXT,
    "template" TEXT NOT NULL,
    "category" "EmailCategory" NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "EmailStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "provider_message_id" TEXT,
    "error_message" TEXT,
    "last_attempt_at" TIMESTAMP(3),
    "next_retry_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "idempotency_key" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_logs_idempotency_key_key" ON "email_logs"("idempotency_key");

-- CreateIndex
CREATE INDEX "email_logs_merchant_id_created_at_idx" ON "email_logs"("merchant_id", "created_at");

-- CreateIndex
CREATE INDEX "email_logs_user_id_created_at_idx" ON "email_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "email_logs_status_next_retry_at_idx" ON "email_logs"("status", "next_retry_at");

-- CreateIndex
CREATE INDEX "email_logs_recipient_email_idx" ON "email_logs"("recipient_email");
