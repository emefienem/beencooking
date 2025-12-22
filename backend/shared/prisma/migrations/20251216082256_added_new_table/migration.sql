/*
  Warnings:

  - A unique constraint covering the columns `[checkoutRequestId,merchantId]` on the table `MpesaPaymentContext` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "MpesaPaymentContext_checkoutRequestId_merchantId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "MpesaPaymentContext_checkoutRequestId_merchantId_key" ON "MpesaPaymentContext"("checkoutRequestId", "merchantId");
