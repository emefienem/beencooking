/*
  Warnings:

  - You are about to drop the column `merchant_id` on the `idempotency_keys` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[key,scopeId]` on the table `idempotency_keys` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `scopeId` to the `idempotency_keys` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "idempotency_keys" DROP CONSTRAINT "idempotency_keys_merchant_id_fkey";

-- DropIndex
DROP INDEX "idempotency_keys_key_merchant_id_key";

-- DropIndex
DROP INDEX "idempotency_keys_merchant_id_idx";

-- AlterTable
ALTER TABLE "idempotency_keys" DROP COLUMN "merchant_id",
ADD COLUMN     "scopeId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "idempotency_keys_scopeId_idx" ON "idempotency_keys"("scopeId");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_key_scopeId_key" ON "idempotency_keys"("key", "scopeId");
