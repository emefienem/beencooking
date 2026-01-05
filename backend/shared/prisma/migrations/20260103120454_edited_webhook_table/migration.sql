/*
  Warnings:

  - You are about to drop the column `webhookVerified` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `webhook_secret` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `webhook_url` on the `merchants` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "webhookVerified",
DROP COLUMN "webhook_secret",
DROP COLUMN "webhook_url",
ADD COLUMN     "webhook_secret_live" TEXT,
ADD COLUMN     "webhook_secret_test" TEXT,
ADD COLUMN     "webhook_url_live" TEXT,
ADD COLUMN     "webhook_url_test" TEXT,
ADD COLUMN     "webhook_verified_live" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "webhook_verified_test" BOOLEAN NOT NULL DEFAULT false;
