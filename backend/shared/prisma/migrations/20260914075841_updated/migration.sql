-- AlterTable
ALTER TABLE "GlobalUser" ADD COLUMN     "demoExpiresAt" TIMESTAMP(3),
ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "merchants" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false;
