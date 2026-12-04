ALTER TABLE "Payment" ADD COLUMN "feePaise" INTEGER, ADD COLUMN "feeTaxPaise" INTEGER, ADD COLUMN "expectedNetPaise" INTEGER, ADD COLUMN "bankNetPaise" INTEGER, ADD COLUMN "feeSyncedAt" TIMESTAMP(3);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_fee_bounds" CHECK ("feePaise" >= 0 AND "feeTaxPaise" >= 0 AND "feeTaxPaise" <= "feePaise" AND "expectedNetPaise" >= 0 AND "bankNetPaise" >= 0);
-- Legacy reconciliation was based on rounded values and did not prove bank credit.
UPDATE "Payment" SET "reconciled"=false WHERE "gateway"='razorpay';
