-- CreateTable
CREATE TABLE "MpesaPaymentContext" (
    "id" TEXT NOT NULL,
    "checkoutRequestId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "paymentActorId" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "riskScore" DOUBLE PRECISION NOT NULL,
    "riskRecommendation" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MpesaPaymentContext_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MpesaPaymentContext_checkoutRequestId_key" ON "MpesaPaymentContext"("checkoutRequestId");

-- CreateIndex
CREATE INDEX "MpesaPaymentContext_merchantId_idx" ON "MpesaPaymentContext"("merchantId");

-- CreateIndex
CREATE INDEX "MpesaPaymentContext_paymentActorId_idx" ON "MpesaPaymentContext"("paymentActorId");
