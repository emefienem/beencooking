/*
  Warnings:

  - You are about to drop the column `verificationExpiresAt` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `verificationToken` on the `merchants` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "verificationExpiresAt",
DROP COLUMN "verificationToken",
ADD COLUMN     "verificationExpiresAtLive" TIMESTAMP(3),
ADD COLUMN     "verificationExpiresAtTest" TIMESTAMP(3),
ADD COLUMN     "verificationTokenLive" TEXT,
ADD COLUMN     "verificationTokenTest" TEXT;
