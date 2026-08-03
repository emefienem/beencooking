-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentEventType" ADD VALUE 'REFUND_CREATED';
ALTER TYPE "PaymentEventType" ADD VALUE 'REFUND_SUCCEEDED';
ALTER TYPE "PaymentEventType" ADD VALUE 'REFUND_FAILED';
ALTER TYPE "PaymentEventType" ADD VALUE 'DISPUTE_OPENED';
ALTER TYPE "PaymentEventType" ADD VALUE 'DISPUTE_RESOLVED';
ALTER TYPE "PaymentEventType" ADD VALUE 'MERCHANT_WEBHOOK_QUEUED';
ALTER TYPE "PaymentEventType" ADD VALUE 'MERCHANT_WEBHOOK_DELIVERED';
ALTER TYPE "PaymentEventType" ADD VALUE 'MERCHANT_WEBHOOK_FAILED';
