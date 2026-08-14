/*
  Warnings:

  - You are about to drop the column `stripeRequirementsDue` on the `merchants` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "stripeRequirementsDue",
ADD COLUMN     "stripe_requirements_due" JSONB;
