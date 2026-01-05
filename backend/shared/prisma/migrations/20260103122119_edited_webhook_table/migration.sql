/*
  Warnings:

  - Added the required column `environment` to the `webhooks` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "webhooks" ADD COLUMN     "environment" "Environment" NOT NULL;
