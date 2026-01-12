/*
  Warnings:

  - The `context` column on the `risk_scores` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Added the required column `phase` to the `risk_scores` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "RiskPhase" AS ENUM ('INTENT', 'TRANSACTION', 'REFUND');

-- AlterTable
ALTER TABLE "risk_scores" ADD COLUMN     "phase" "RiskPhase" NOT NULL,
DROP COLUMN "context",
ADD COLUMN     "context" JSONB;

-- DropEnum
DROP TYPE "RiskContext";
