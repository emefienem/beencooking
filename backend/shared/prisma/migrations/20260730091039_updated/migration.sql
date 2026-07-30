-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "payment_type" "PaymentType" NOT NULL DEFAULT 'ONE_TIME';
