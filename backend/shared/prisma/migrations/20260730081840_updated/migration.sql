/*
  Warnings:

  - Added the required column `environment` to the `subscription_plans` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "subscription_plans" ADD COLUMN     "environment" "Environment" NOT NULL;
