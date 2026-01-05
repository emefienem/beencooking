/*
  Warnings:

  - You are about to drop the column `verificationExpiresAtLive` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `verificationExpiresAtTest` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `verificationTokenLive` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `verificationTokenTest` on the `merchants` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "verificationExpiresAtLive",
DROP COLUMN "verificationExpiresAtTest",
DROP COLUMN "verificationTokenLive",
DROP COLUMN "verificationTokenTest",
ADD COLUMN     "verification_expires_at_live" TIMESTAMP(3),
ADD COLUMN     "verification_expires_at_test" TIMESTAMP(3),
ADD COLUMN     "verification_token_live" TEXT,
ADD COLUMN     "verification_token_test" TEXT;
