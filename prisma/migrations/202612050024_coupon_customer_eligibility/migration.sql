ALTER TABLE "Coupon" ADD COLUMN "minDeliveredOrders" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "eligibleCustomerIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
CREATE INDEX "Order_couponCode_createdAt_idx" ON "Order"("couponCode", "createdAt");
CREATE INDEX "Order_userId_couponCode_status_idx" ON "Order"("userId", "couponCode", "status");
