ALTER TABLE "Order" ADD COLUMN "deliveredAt" TIMESTAMP(3);
ALTER TABLE "ReturnRequest" ADD COLUMN "allocationSnapshot" TEXT;
