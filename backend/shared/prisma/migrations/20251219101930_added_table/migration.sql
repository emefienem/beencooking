/*
  Warnings:

  - You are about to drop the column `balance` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `currency` on the `merchants` table. All the data in the column will be lost.
  - The `status` column on the `payment_intents` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Added the required column `environment` to the `balance_logs` table without a default value. This is not possible if the table is not empty.
  - Added the required column `environment` to the `payment_intents` table without a default value. This is not possible if the table is not empty.
  - Added the required column `environment` to the `refunds` table without a default value. This is not possible if the table is not empty.
  - Added the required column `environment` to the `transactions` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "PaymentIntentStatus" AS ENUM ('REQUIRES_CONFIRMATION', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "Environment" AS ENUM ('TEST', 'LIVE');

-- AlterEnum
ALTER TYPE "TransactionStatus" ADD VALUE 'PARTIALLY_REFUNDED';

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_payment_intent_id_fkey";

-- AlterTable
ALTER TABLE "balance_logs" ADD COLUMN     "environment" "Environment" NOT NULL;

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "balance",
DROP COLUMN "currency",
ADD COLUMN     "heldBalance" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "liveBalance" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "liveCurrency" TEXT NOT NULL DEFAULT 'USD',
ADD COLUMN     "testBalance" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "testCurrency" TEXT NOT NULL DEFAULT 'USD';

-- AlterTable
ALTER TABLE "payment_intents" ADD COLUMN     "environment" "Environment" NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "PaymentIntentStatus" NOT NULL DEFAULT 'REQUIRES_CONFIRMATION';

-- AlterTable
ALTER TABLE "refunds" ADD COLUMN     "environment" "Environment" NOT NULL;

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "environment" "Environment" NOT NULL,
ADD COLUMN     "refundedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "reason" TEXT NOT NULL,
    "environment" "Environment" NOT NULL,
    "status" "DisputeStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dispute_merchantId_environment_idx" ON "Dispute"("merchantId", "environment");

-- CreateIndex
CREATE INDEX "Dispute_transactionId_idx" ON "Dispute"("transactionId");

-- CreateIndex
CREATE INDEX "Dispute_merchantId_idx" ON "Dispute"("merchantId");

-- CreateIndex
CREATE INDEX "payment_intents_merchant_id_environment_idx" ON "payment_intents"("merchant_id", "environment");

-- CreateIndex
CREATE INDEX "payment_intents_status_idx" ON "payment_intents"("status");

-- CreateIndex
CREATE INDEX "refunds_merchant_id_environment_idx" ON "refunds"("merchant_id", "environment");

-- CreateIndex
CREATE INDEX "transactions_merchant_id_environment_idx" ON "transactions"("merchant_id", "environment");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_payment_intent_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
