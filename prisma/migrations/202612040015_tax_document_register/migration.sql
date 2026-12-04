CREATE TABLE "TaxDocument" ("id" TEXT NOT NULL PRIMARY KEY,"orderId" TEXT NOT NULL,"refundId" TEXT,"kind" TEXT NOT NULL,"supplierGstin" TEXT NOT NULL,"financialYear" TEXT NOT NULL,"number" TEXT NOT NULL,"issuedOn" TIMESTAMP(3) NOT NULL,"reviewReference" TEXT NOT NULL,"originalDocumentId" TEXT,"snapshot" TEXT NOT NULL,"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "TaxDocument_kind_check" CHECK ("kind" IN ('invoice','credit_note')));
CREATE UNIQUE INDEX "TaxDocument_refundId_key" ON "TaxDocument"("refundId");
CREATE UNIQUE INDEX "TaxDocument_supplierGstin_financialYear_number_key" ON "TaxDocument"("supplierGstin","financialYear","number");
CREATE INDEX "TaxDocument_orderId_kind_idx" ON "TaxDocument"("orderId","kind");
