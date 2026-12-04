CREATE TABLE "SettlementAdjustment" ("id" TEXT NOT NULL PRIMARY KEY,"paymentId" TEXT NOT NULL,"kind" TEXT NOT NULL,"amountPaise" INTEGER NOT NULL,"reference" TEXT NOT NULL,"refundId" TEXT,"evidence" TEXT NOT NULL,"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "SettlementAdjustment_amount_check" CHECK ("amountPaise">0),CONSTRAINT "SettlementAdjustment_kind_check" CHECK ("kind" IN ('refund','debit','credit')),CONSTRAINT "SettlementAdjustment_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX "SettlementAdjustment_refundId_key" ON "SettlementAdjustment"("refundId");
CREATE UNIQUE INDEX "SettlementAdjustment_paymentId_reference_key" ON "SettlementAdjustment"("paymentId","reference");
CREATE INDEX "SettlementAdjustment_paymentId_idx" ON "SettlementAdjustment"("paymentId");
