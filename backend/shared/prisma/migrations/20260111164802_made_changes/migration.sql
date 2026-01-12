-- AlterEnum
ALTER TYPE "WebhookStatus" ADD VALUE 'CANCELLED';

-- DropForeignKey
ALTER TABLE "admin_profiles" DROP CONSTRAINT "admin_profiles_userId_fkey";

-- AlterTable
ALTER TABLE "admin_profiles" ADD COLUMN     "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "merchants" ADD COLUMN     "webhooksPaused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "webhooksPausedAt" TIMESTAMP(3),
ADD COLUMN     "webhooksPausedBy" TEXT;

-- CreateTable
CREATE TABLE "admin_sessions" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" TEXT NOT NULL,
    "twoFactorVerified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_2fa_temp" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_2fa_temp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_2fa_setup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_2fa_setup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_ip_allowlist" (
    "id" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "addedBy" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_ip_allowlist_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_sessionToken_key" ON "admin_sessions"("sessionToken");

-- CreateIndex
CREATE INDEX "admin_sessions_userId_idx" ON "admin_sessions"("userId");

-- CreateIndex
CREATE INDEX "admin_sessions_expiresAt_idx" ON "admin_sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_2fa_temp_token_key" ON "admin_2fa_temp"("token");

-- CreateIndex
CREATE INDEX "admin_2fa_temp_userId_idx" ON "admin_2fa_temp"("userId");

-- CreateIndex
CREATE INDEX "admin_2fa_temp_expiresAt_idx" ON "admin_2fa_temp"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_2fa_setup_userId_key" ON "admin_2fa_setup"("userId");

-- CreateIndex
CREATE INDEX "admin_2fa_setup_expiresAt_idx" ON "admin_2fa_setup"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_ip_allowlist_ipAddress_key" ON "admin_ip_allowlist"("ipAddress");

-- AddForeignKey
ALTER TABLE "admin_profiles" ADD CONSTRAINT "admin_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_2fa_temp" ADD CONSTRAINT "admin_2fa_temp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_2fa_setup" ADD CONSTRAINT "admin_2fa_setup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
