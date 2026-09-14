-- AlterTable
ALTER TABLE "refunds" ADD COLUMN     "provider" "PaymentProvider",
ADD COLUMN     "provider_refund_id" TEXT;

-- CreateIndex
CREATE INDEX "refunds_provider_refund_id_idx" ON "refunds"("provider_refund_id");
