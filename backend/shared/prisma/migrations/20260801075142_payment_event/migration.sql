-- CreateEnum
CREATE TYPE "PaymentEventType" AS ENUM ('INTENT_CREATED', 'INTENT_CONFIRMED', 'RISK_STARTED', 'RISK_COMPLETED', 'PROVIDER_REQUEST', 'PROVIDER_RESPONSE', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'WEBHOOK_RECEIVED', 'WEBHOOK_PROCESSED', 'BALANCE_UPDATED');

-- CreateEnum
CREATE TYPE "PaymentEventSource" AS ENUM ('API', 'RISK_ENGINE', 'GATEWAY', 'WEBHOOK', 'SYSTEM');

-- CreateTable
CREATE TABLE "payment_events" (
    "id" TEXT NOT NULL,
    "payment_intent_id" TEXT,
    "transaction_id" TEXT,
    "merchant_id" TEXT NOT NULL,
    "correlation_id" TEXT,
    "request_id" TEXT,
    "type" "PaymentEventType" NOT NULL,
    "source" "PaymentEventSource" NOT NULL,
    "status" TEXT,
    "message" TEXT,
    "provider" TEXT,
    "provider_request_id" TEXT,
    "provider_event_id" TEXT,
    "metadata" JSONB,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_events_payment_intent_id_occurred_at_idx" ON "payment_events"("payment_intent_id", "occurred_at");

-- CreateIndex
CREATE INDEX "payment_events_transaction_id_occurred_at_idx" ON "payment_events"("transaction_id", "occurred_at");

-- CreateIndex
CREATE INDEX "payment_events_correlation_id_occurred_at_idx" ON "payment_events"("correlation_id", "occurred_at");

-- CreateIndex
CREATE INDEX "payment_events_merchant_id_occurred_at_idx" ON "payment_events"("merchant_id", "occurred_at");
