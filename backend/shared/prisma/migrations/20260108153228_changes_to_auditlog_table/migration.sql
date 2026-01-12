-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "merchant_id" TEXT;

-- CreateIndex
CREATE INDEX "audit_logs_merchant_id_idx" ON "audit_logs"("merchant_id");
