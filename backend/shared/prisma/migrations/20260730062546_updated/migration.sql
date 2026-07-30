/*
  Warnings:

  - Added the required column `environment` to the `customer_subscriptions` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "customer_subscriptions" ADD COLUMN     "environment" "Environment" NOT NULL;
