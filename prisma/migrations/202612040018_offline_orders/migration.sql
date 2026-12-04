ALTER TABLE "Order" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'website', ADD COLUMN "offlineKey" TEXT;
CREATE UNIQUE INDEX "Order_offlineKey_key" ON "Order"("offlineKey");
