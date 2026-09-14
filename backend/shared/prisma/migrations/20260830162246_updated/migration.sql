-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('STRIPE', 'ADYEN');

-- CreateEnum
CREATE TYPE "RoutingMode" AS ENUM ('AUTOMATIC', 'MANUAL');

-- AlterTable
ALTER TABLE "merchants" ADD COLUMN     "adyen_merchant_account" TEXT,
ADD COLUMN     "enabled_providers" "PaymentProvider"[] DEFAULT ARRAY['STRIPE']::"PaymentProvider"[],
ADD COLUMN     "preferred_provider" "PaymentProvider",
ADD COLUMN     "provider_routing_mode" "RoutingMode" NOT NULL DEFAULT 'AUTOMATIC';

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "provider" "PaymentProvider",
ADD COLUMN     "provider_charge_id" TEXT;
