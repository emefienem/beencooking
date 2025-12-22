-- DropIndex
DROP INDEX "MpesaPaymentContext_merchantId_idx";

-- CreateIndex
CREATE INDEX "MpesaPaymentContext_checkoutRequestId_merchantId_idx" ON "MpesaPaymentContext"("checkoutRequestId", "merchantId");
