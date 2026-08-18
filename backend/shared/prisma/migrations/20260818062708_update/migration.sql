-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'REFUND_CREATED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'PAYOUT_SUCCEEDED', 'PAYOUT_FAILED', 'WEBHOOK_CONFIGURED', 'WEBHOOK_VERIFIED', 'WEBHOOK_SECRET_ROTATED', 'SYSTEM');

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "environment" "Environment",
    "metadata" JSONB,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_merchant_id_read_created_at_idx" ON "notifications"("merchant_id", "read", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_created_at_idx" ON "notifications"("user_id", "read", "created_at");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
