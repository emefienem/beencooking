/*
  Warnings:

  - You are about to drop the column `kyc_approved_at` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `kyc_notes` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `kyc_submitted_at` on the `merchants` table. All the data in the column will be lost.
  - The `kyc_status` column on the `merchants` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- CreateEnum
CREATE TYPE "KYCStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "KYCSubmissionStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'MORE_INFO_NEEDED');

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "kyc_approved_at",
DROP COLUMN "kyc_notes",
DROP COLUMN "kyc_submitted_at",
ADD COLUMN     "liveApiKeyHash" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
DROP COLUMN "kyc_status",
ADD COLUMN     "kyc_status" "KYCStatus" NOT NULL DEFAULT 'NOT_STARTED';

-- DropEnum
DROP TYPE "KycStatus";

-- CreateTable
CREATE TABLE "kyc_submissions" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "businessRegistrationNumber" TEXT NOT NULL,
    "businessType" TEXT NOT NULL,
    "businessAddress" TEXT NOT NULL,
    "ownerFirstName" TEXT NOT NULL,
    "ownerLastName" TEXT NOT NULL,
    "ownerEmail" TEXT NOT NULL,
    "ownerPhone" TEXT NOT NULL,
    "ownerDateOfBirth" TIMESTAMP(3) NOT NULL,
    "ownerIdNumber" TEXT NOT NULL,
    "documents" TEXT NOT NULL,
    "bankAccount" TEXT NOT NULL,
    "website" TEXT,
    "monthlyVolume" DOUBLE PRECISION,
    "averageTransactionSize" DOUBLE PRECISION,
    "businessDescription" TEXT NOT NULL,
    "status" "KYCSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kyc_submissions_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "kyc_submissions" ADD CONSTRAINT "kyc_submissions_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "merchants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
