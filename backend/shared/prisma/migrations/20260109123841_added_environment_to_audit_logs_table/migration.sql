-- CreateIndex
CREATE INDEX "audit_logs_merchant_id_environment_created_at_idx" ON "audit_logs"("merchant_id", "environment", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_environment_created_at_idx" ON "audit_logs"("user_id", "environment", "created_at");
