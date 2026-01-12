/*
  Warnings:

  - Added the required column `signals` to the `risk_scores` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "risk_scores" ADD COLUMN     "signals" JSONB NOT NULL;
