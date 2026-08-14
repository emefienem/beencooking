/*
  Warnings:

  - You are about to drop the column `payout_bank_last4_live` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `payout_bank_name_live` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_charges_enabled_live` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_connected_account_id_live` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_details_submitted_live` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_onboarding_status_live` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `stripe_payouts_enabled_live` on the `merchants` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "merchants_stripe_connected_account_id_live_key";

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "payout_bank_last4_live",
DROP COLUMN "payout_bank_name_live",
DROP COLUMN "stripe_charges_enabled_live",
DROP COLUMN "stripe_connected_account_id_live",
DROP COLUMN "stripe_details_submitted_live",
DROP COLUMN "stripe_onboarding_status_live",
DROP COLUMN "stripe_payouts_enabled_live";
