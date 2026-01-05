/*
  Warnings:

  - You are about to drop the column `heldBalance` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `liveBalance` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `liveCurrency` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `testBalance` on the `merchants` table. All the data in the column will be lost.
  - You are about to drop the column `testCurrency` on the `merchants` table. All the data in the column will be lost.
  - The `currency` column on the `payment_intents` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `currency` column on the `transactions` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Added the required column `country` to the `GlobalUser` table without a default value. This is not possible if the table is not empty.
  - Added the required column `default_currency` to the `GlobalUser` table without a default value. This is not possible if the table is not empty.
  - Added the required column `business_country` to the `merchants` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "SupportedCountry" AS ENUM ('DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'IE', 'PT', 'NG', 'KE', 'GH', 'ZA', 'EG');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('EUR', 'NGN', 'KES', 'GHS', 'ZAR', 'EGP');

-- AlterTable
ALTER TABLE "GlobalUser" ADD COLUMN     "country" "SupportedCountry" NOT NULL,
ADD COLUMN     "default_currency" "Currency" NOT NULL;

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "heldBalance",
DROP COLUMN "liveBalance",
DROP COLUMN "liveCurrency",
DROP COLUMN "testBalance",
DROP COLUMN "testCurrency",
ADD COLUMN     "business_country" "SupportedCountry" NOT NULL,
ADD COLUMN     "held_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "live_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "live_currency" "Currency" NOT NULL DEFAULT 'EUR',
ADD COLUMN     "test_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "test_currency" "Currency" NOT NULL DEFAULT 'EUR';

-- AlterTable
ALTER TABLE "payment_intents" DROP COLUMN "currency",
ADD COLUMN     "currency" "Currency" NOT NULL DEFAULT 'EUR';

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "exchange_rate" DECIMAL(10,6),
ADD COLUMN     "original_amount" DECIMAL(18,2),
ADD COLUMN     "original_currency" "Currency",
DROP COLUMN "currency",
ADD COLUMN     "currency" "Currency" NOT NULL DEFAULT 'EUR';
