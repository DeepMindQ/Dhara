ALTER TABLE "Coupon" ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'all', ADD COLUMN "perCustomerLimit" INTEGER, ADD COLUMN "eligibleCategory" TEXT, ADD COLUMN "eligibleProductId" TEXT;
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_audience_valid" CHECK ("audience" IN ('all','first','repeat')), ADD CONSTRAINT "Coupon_per_customer_positive" CHECK ("perCustomerLimit" IS NULL OR "perCustomerLimit">0);
