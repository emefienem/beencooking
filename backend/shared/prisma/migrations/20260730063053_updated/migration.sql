-- AlterTable
ALTER TABLE "customer_subscriptions" ADD COLUMN     "stripe_customer_id" TEXT,
ADD COLUMN     "stripe_payment_method_id" TEXT;

-- CreateIndex
CREATE INDEX "customer_subscriptions_merchant_id_environment_idx" ON "customer_subscriptions"("merchant_id", "environment");
