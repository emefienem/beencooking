/*
  Warnings:

  - A unique constraint covering the columns `[provider_dispute_id]` on the table `disputes` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "disputes" ADD COLUMN     "provider" "PaymentProvider",
ADD COLUMN     "provider_dispute_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "disputes_provider_dispute_id_key" ON "disputes"("provider_dispute_id");
