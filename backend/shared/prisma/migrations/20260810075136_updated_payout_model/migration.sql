/*
  Warnings:

  - You are about to drop the column `bank_account_id` on the `payouts` table. All the data in the column will be lost.
  - You are about to drop the `merchant_bank_accounts` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[stripe_transfer_id]` on the table `payouts` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "merchant_bank_accounts" DROP CONSTRAINT "merchant_bank_accounts_merchant_id_fkey";

-- DropForeignKey
ALTER TABLE "payouts" DROP CONSTRAINT "payouts_bank_account_id_fkey";

-- DropIndex
DROP INDEX "payouts_bank_account_id_idx";

-- AlterTable
ALTER TABLE "payouts" DROP COLUMN "bank_account_id",
ADD COLUMN     "stripe_transfer_id" TEXT;

-- DropTable
DROP TABLE "merchant_bank_accounts";

-- CreateIndex
CREATE UNIQUE INDEX "payouts_stripe_transfer_id_key" ON "payouts"("stripe_transfer_id");
