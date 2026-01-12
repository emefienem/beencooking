-- CreateEnum
CREATE TYPE "RiskContext" AS ENUM ('INTENT', 'TRANSACTION');

-- AlterTable
ALTER TABLE "risk_scores" ADD COLUMN     "context" "RiskContext" NOT NULL DEFAULT 'INTENT';
