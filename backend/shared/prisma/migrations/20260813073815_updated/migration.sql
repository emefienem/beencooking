/*
  Warnings:

  - You are about to drop the column `payout_bank_last4_test` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `payout_bank_name_test` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_charges_enabled_test` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_connected_account_id_test` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_details_submitted_test` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_onboarding_status_test` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_payouts_enabled_test` on the `merchants` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[stripe_connected_account_id]` on the table `merchants` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "merchants_stripe_connected_account_id_test_key";

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "payout_bank_last4_test",
DROP COLUMN "payout_bank_name_test",
DROP COLUMN "stripe_charges_enabled_test",
DROP COLUMN "stripe_connected_account_id_test",
DROP COLUMN "stripe_details_submitted_test",
DROP COLUMN "stripe_onboarding_status_test",
DROP COLUMN "stripe_payouts_enabled_test",
ADD COLUMN     "payout_bank_last4" TEXT,
ADD COLUMN     "payout_bank_name" TEXT,
ADD COLUMN     "stripe_charges_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_connected_account_id" TEXT,
ADD COLUMN     "stripe_details_submitted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stripe_onboarding_status" "StripeOnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "stripe_payouts_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "merchants_stripe_connected_account_id_key" ON "merchants"("stripe_connected_account_id");
