-- CreateTable
CREATE TABLE "actor_devices" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "deviceType" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "isTrusted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "actor_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_actor_devices" (
    "id" TEXT NOT NULL,
    "paymentActorId" TEXT NOT NULL,
    "actorDeviceId" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_actor_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "actor_devices_fingerprint_key" ON "actor_devices"("fingerprint");

-- CreateIndex
CREATE INDEX "payment_actor_devices_actorDeviceId_idx" ON "payment_actor_devices"("actorDeviceId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_actor_devices_paymentActorId_actorDeviceId_key" ON "payment_actor_devices"("paymentActorId", "actorDeviceId");

-- AddForeignKey
ALTER TABLE "payment_actor_devices" ADD CONSTRAINT "payment_actor_devices_paymentActorId_fkey" FOREIGN KEY ("paymentActorId") REFERENCES "payment_actors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_actor_devices" ADD CONSTRAINT "payment_actor_devices_actorDeviceId_fkey" FOREIGN KEY ("actorDeviceId") REFERENCES "actor_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
