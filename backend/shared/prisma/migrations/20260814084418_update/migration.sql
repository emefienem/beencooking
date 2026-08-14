-- AlterTable
ALTER TABLE "merchants" ADD COLUMN     "stripeRequirementsDue" JSONB,
ADD COLUMN     "stripe_disabled_reason" TEXT,
ADD COLUMN     "stripe_requirements_errors" JSONB,
ADD COLUMN     "stripe_requirements_eventually_due" JSONB;
