-- DropIndex
DROP INDEX "payment_actors_device_fingerprint_ip_address_key";

-- CreateIndex
CREATE INDEX "payment_intents_merchant_id_status_created_at_idx" ON "payment_intents"("merchant_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "risk_scores_payment_actor_id_created_at_idx" ON "risk_scores"("payment_actor_id", "created_at");

-- CreateIndex
CREATE INDEX "transactions_merchant_id_created_at_idx" ON "transactions"("merchant_id", "created_at");
