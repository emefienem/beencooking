/*
  Warnings:

  - You are about to drop the column `api_key_hash` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `api_key_last_used` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `liveApiKeyHash` on the `merchants` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "ApiKeyEnvironment" AS ENUM ('TEST', 'LIVE');

-- DropIndex
DROP INDEX "merchants_api_key_hash_key";

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "api_key_hash",
DROP COLUMN "api_key_last_used",
DROP COLUMN "liveApiKeyHash";

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "environment" "ApiKeyEnvironment" NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ApiKey_keyHash_idx" ON "ApiKey"("keyHash");

-- CreateIndex
CREATE INDEX "ApiKey_merchantId_idx" ON "ApiKey"("merchantId");

-- AddForeignKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
