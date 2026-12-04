ALTER TABLE "Payment" ADD COLUMN "gatewayCreateState" TEXT NOT NULL DEFAULT 'not_started';
CREATE UNIQUE INDEX "Payment_gatewayOrderId_key" ON "Payment"("gatewayOrderId");
ALTER TABLE "WebhookEvent" ADD COLUMN "claimedAt" TIMESTAMP(3), ADD COLUMN "claimToken" TEXT;
