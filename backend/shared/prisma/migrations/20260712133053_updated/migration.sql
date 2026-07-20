-- AlterTable
ALTER TABLE "EarlyAccessRequest" ADD COLUMN     "biggestPaymentChallenge" TEXT,
ADD COLUMN     "companyName" TEXT,
ADD COLUMN     "currentPaymentProvider" TEXT,
ADD COLUMN     "industry" TEXT,
ADD COLUMN     "monthlyPaymentVolume" TEXT;

-- CreateIndex
CREATE INDEX "EarlyAccessRequest_industry_idx" ON "EarlyAccessRequest"("industry");
