CREATE TABLE "BusinessExpense" ("id" TEXT PRIMARY KEY,"orderId" TEXT,"category" TEXT NOT NULL,"amountPaise" INTEGER NOT NULL CHECK ("amountPaise">=0),"incurredAt" TIMESTAMP(3) NOT NULL,"reference" TEXT NOT NULL,"note" TEXT,"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"reversedAt" TIMESTAMP(3),"reversalReason" TEXT);
CREATE INDEX "BusinessExpense_orderId_idx" ON "BusinessExpense"("orderId");
CREATE INDEX "BusinessExpense_incurredAt_idx" ON "BusinessExpense"("incurredAt");
CREATE UNIQUE INDEX "BusinessExpense_category_reference_key" ON "BusinessExpense"("category","reference");
