/*
  Warnings:

  - You are about to drop the column `risk_score` on the `customers` table. All the data in the column will be lost.
  - You are about to drop the column `total_spent` on the `customers` table. All the data in the column will be lost.
  - You are about to drop the column `transaction_count` on the `customers` table. All the data in the column will be lost.
  - You are about to drop the column `customer_id` on the `payment_intents` table. All the data in the column will be lost.
  - You are about to drop the column `customer_id` on the `risk_scores` table. All the data in the column will be lost.
  - You are about to drop the column `customer_id` on the `transactions` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[linked_payment_actor_id]` on the table `customers` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "payment_intents" DROP CONSTRAINT "payment_intents_customer_id_fkey";

-- DropForeignKey
ALTER TABLE "risk_scores" DROP CONSTRAINT "risk_scores_customer_id_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_customer_id_fkey";

-- DropIndex
DROP INDEX "payment_intents_customer_id_idx";

-- DropIndex
DROP INDEX "risk_scores_customer_id_idx";

-- DropIndex
DROP INDEX "transactions_customer_id_idx";

-- AlterTable
ALTER TABLE "customers" DROP COLUMN "risk_score",
DROP COLUMN "total_spent",
DROP COLUMN "transaction_count",
ADD COLUMN     "email" TEXT,
ADD COLUMN     "linked_payment_actor_id" TEXT;

-- AlterTable
ALTER TABLE "payment_intents" DROP COLUMN "customer_id",
ADD COLUMN     "merchant_customer_ref" TEXT,
ADD COLUMN     "payment_actor_id" TEXT;

-- AlterTable
ALTER TABLE "risk_scores" DROP COLUMN "customer_id",
ADD COLUMN     "actor_history_score" INTEGER,
ADD COLUMN     "payment_actor_id" TEXT;

-- AlterTable
ALTER TABLE "transactions" DROP COLUMN "customer_id",
ADD COLUMN     "payment_actor_id" TEXT;

-- CreateTable
CREATE TABLE "payment_actors" (
    "id" TEXT NOT NULL,
    "device_fingerprint" TEXT,
    "ip_address" TEXT,
    "bank_account_hash" TEXT,
    "sender_name_hash" TEXT,
    "country" TEXT,
    "user_agent" TEXT,
    "total_paid" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "transaction_count" INTEGER NOT NULL DEFAULT 0,
    "risk_score" INTEGER NOT NULL DEFAULT 0,
    "risk_level" "RiskLevel" NOT NULL DEFAULT 'LOW',
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "block_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_actors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_actors_bank_account_hash_idx" ON "payment_actors"("bank_account_hash");

-- CreateIndex
CREATE INDEX "payment_actors_sender_name_hash_idx" ON "payment_actors"("sender_name_hash");

-- CreateIndex
CREATE INDEX "payment_actors_device_fingerprint_idx" ON "payment_actors"("device_fingerprint");

-- CreateIndex
CREATE INDEX "payment_actors_ip_address_idx" ON "payment_actors"("ip_address");

-- CreateIndex
CREATE INDEX "payment_actors_risk_level_idx" ON "payment_actors"("risk_level");

-- CreateIndex
CREATE UNIQUE INDEX "payment_actors_device_fingerprint_ip_address_key" ON "payment_actors"("device_fingerprint", "ip_address");

-- CreateIndex
CREATE UNIQUE INDEX "customers_linked_payment_actor_id_key" ON "customers"("linked_payment_actor_id");

-- CreateIndex
CREATE INDEX "payment_intents_payment_actor_id_idx" ON "payment_intents"("payment_actor_id");

-- CreateIndex
CREATE INDEX "payment_intents_merchant_customer_ref_idx" ON "payment_intents"("merchant_customer_ref");

-- CreateIndex
CREATE INDEX "risk_scores_payment_actor_id_idx" ON "risk_scores"("payment_actor_id");

-- CreateIndex
CREATE INDEX "transactions_payment_actor_id_idx" ON "transactions"("payment_actor_id");

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_payment_actor_id_fkey" FOREIGN KEY ("payment_actor_id") REFERENCES "payment_actors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_scores" ADD CONSTRAINT "risk_scores_payment_actor_id_fkey" FOREIGN KEY ("payment_actor_id") REFERENCES "payment_actors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
