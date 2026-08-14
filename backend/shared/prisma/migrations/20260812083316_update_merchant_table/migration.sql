/*
  Warnings:

  - You are about to drop the column `payout_bank_last4` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `payout_bank_name` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_charges_enabled` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_connected_account_id` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_details_submitted` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_onboarding_status` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_payouts_enabled` on the `merchants` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[stripe_connected_account_id_test]` on the table `merchants` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[stripe_connected_account_id_live]` on the table `merchants` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "merchants_stripe_connected_account_id_key";

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "payout_bank_last4",
DROP COLUMN "payout_bank_name",
DROP COLUMN "stripe_charges_enabled",
DROP COLUMN "stripe_connected_account_id",
DROP COLUMN "stripe_details_submitted",
DROP COLUMN "stripe_onboarding_status",
DROP COLUMN "stripe_payouts_enabled",
ADD COLUMN     "payout_bank_last4_live" TEXT,
ADD COLUMN     "payout_bank_last4_test" TEXT,
ADD COLUMN     "payout_bank_name_live" TEXT,
ADD COLUMN     "payout_bank_name_test" TEXT,
ADD COLUMN     "stripe_charges_enabled_live" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_charges_enabled_test" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_connected_account_id_live" TEXT,
ADD COLUMN     "stripe_connected_account_id_test" TEXT,
ADD COLUMN     "stripe_details_submitted_live" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_details_submitted_test" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_onboarding_status_live" "StripeOnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "stripe_onboarding_status_test" "StripeOnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "stripe_payouts_enabled_live" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_payouts_enabled_test" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "merchants_stripe_connected_account_id_test_key" ON "merchants"("stripe_connected_account_id_test");

-- CreateIndex
CREATE UNIQUE INDEX "merchants_stripe_connected_account_id_live_key" ON "merchants"("stripe_connected_account_id_live");
