-- Retire unused supplier infrastructure only when no source records exist.
-- Preserve migration history, order/replacement cost snapshots, stock journal and financial records.
BEGIN;
LOCK TABLE "Supplier","StockReceipt","PurchaseOrder","PurchaseOrderLine","ProcurementReceipt" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM "Supplier") OR EXISTS (SELECT 1 FROM "StockReceipt")
 OR EXISTS (SELECT 1 FROM "PurchaseOrder") OR EXISTS (SELECT 1 FROM "PurchaseOrderLine")
 OR EXISTS (SELECT 1 FROM "ProcurementReceipt") THEN
  RAISE EXCEPTION 'Retail cleanup refused: supplier source records exist; reconcile and archive before proceeding';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION dhara_item_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "OrderItemCost" ("itemId","orderId","productId","qty","unitCostPaise")
 SELECT NEW."id",NEW."orderId",NEW."productId",NEW."qty",c."unitCostPaise"
 FROM "ProductBatch" b JOIN "ProductPackCost" c ON c."productId"=b."productId" AND c."packId"=b."packId"
 WHERE b."id"=NEW."batchId" AND b."productId"=NEW."productId" AND c."unitCostPaise" IS NOT NULL;
 RETURN NEW;
END $$;
DROP TABLE "ProcurementReceipt";
DROP TABLE "PurchaseOrderLine";
DROP TABLE "PurchaseOrder";
DROP TABLE "StockReceipt";
DROP TABLE "Supplier";
COMMIT;
