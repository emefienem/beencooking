-- AlterTable
ALTER TABLE "customer_subscriptions" ADD COLUMN     "customer_email" TEXT;

-- CreateIndex
CREATE INDEX "customer_subscriptions_merchant_id_customer_email_idx" ON "customer_subscriptions"("merchant_id", "customer_email");
