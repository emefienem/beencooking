-- AddForeignKey
ALTER TABLE "adyen_emergency_refunds" ADD CONSTRAINT "adyen_emergency_refunds_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
