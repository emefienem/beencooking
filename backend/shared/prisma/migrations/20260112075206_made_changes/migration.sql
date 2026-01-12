-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "fraudLabeledAt" TIMESTAMP(3),
ADD COLUMN     "fraudLabeledBy" TEXT,
ADD COLUMN     "isFraud" BOOLEAN;
