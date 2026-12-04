ALTER TABLE "Order" ADD COLUMN "packingEvidence" TEXT, ADD COLUMN "handoverReference" TEXT, ADD COLUMN "deliveryReference" TEXT;
CREATE TABLE "OrderEvent" ("id" TEXT NOT NULL PRIMARY KEY,"orderId" TEXT NOT NULL,"kind" TEXT NOT NULL,"status" TEXT NOT NULL,"actorName" TEXT NOT NULL,"detail" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "OrderEvent_orderId_createdAt_idx" ON "OrderEvent"("orderId","createdAt");
