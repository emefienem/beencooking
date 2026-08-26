-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DisputeStatus" ADD VALUE 'RESPONSE_SUBMITTED';
ALTER TYPE "DisputeStatus" ADD VALUE 'UNDER_REVIEW';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentEventType" ADD VALUE 'DISPUTE_RESPONSE_SUBMITTED';
ALTER TYPE "PaymentEventType" ADD VALUE 'DISPUTE_REVIEW_STARTED';

-- AlterTable
ALTER TABLE "Dispute" ADD COLUMN     "evidence" JSONB,
ADD COLUMN     "evidenceIds" TEXT[],
ADD COLUMN     "merchantResponse" TEXT,
ADD COLUMN     "merchantResponseAt" TIMESTAMP(3),
ADD COLUMN     "reviewStartedAt" TIMESTAMP(3);
