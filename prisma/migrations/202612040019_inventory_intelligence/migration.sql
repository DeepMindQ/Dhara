CREATE TABLE "StockMovement" ("id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,"batchId" TEXT NOT NULL,"batchCode" TEXT NOT NULL,"productId" TEXT NOT NULL,"packId" TEXT NOT NULL,"kind" TEXT NOT NULL,"delta" INTEGER NOT NULL,"quantityAfter" INTEGER NOT NULL,"statusAfter" TEXT NOT NULL,"reference" TEXT,"note" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "StockMovement_batchId_createdAt_idx" ON "StockMovement"("batchId","createdAt");
CREATE INDEX "StockMovement_createdAt_idx" ON "StockMovement"("createdAt");
CREATE TABLE "Supplier" ("id" TEXT PRIMARY KEY,"name" TEXT NOT NULL,"contact" TEXT,"active" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX "Supplier_name_key" ON "Supplier"("name");
CREATE TABLE "StockReceipt" ("id" TEXT PRIMARY KEY,"batchId" TEXT NOT NULL,"supplierId" TEXT NOT NULL,"reference" TEXT NOT NULL,"receivedQty" INTEGER NOT NULL CHECK ("receivedQty">0),"unitCostPaise" INTEGER NOT NULL CHECK ("unitCostPaise">=0),"receivedAt" TIMESTAMP(3) NOT NULL,"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "StockReceipt_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE UNIQUE INDEX "StockReceipt_batchId_key" ON "StockReceipt"("batchId");
CREATE INDEX "StockReceipt_supplierId_receivedAt_idx" ON "StockReceipt"("supplierId","receivedAt");
CREATE TABLE "ReorderRule" ("id" TEXT PRIMARY KEY,"productId" TEXT NOT NULL,"packId" TEXT NOT NULL,"minimum" INTEGER NOT NULL CHECK ("minimum">=0));
CREATE UNIQUE INDEX "ReorderRule_productId_packId_key" ON "ReorderRule"("productId","packId");
CREATE TABLE "OrderItemCost" ("itemId" TEXT PRIMARY KEY,"orderId" TEXT NOT NULL,"productId" TEXT,"qty" INTEGER NOT NULL,"unitCostPaise" INTEGER NOT NULL);
CREATE INDEX "OrderItemCost_orderId_idx" ON "OrderItemCost"("orderId");
CREATE TABLE "ReplacementCost" ("id" TEXT PRIMARY KEY,"returnId" TEXT NOT NULL,"orderId" TEXT NOT NULL,"batchId" TEXT NOT NULL,"qty" INTEGER NOT NULL,"unitCostPaise" INTEGER);
CREATE INDEX "ReplacementCost_orderId_idx" ON "ReplacementCost"("orderId");
-- Opening balance is explicitly a migration snapshot, not reconstructed history.
INSERT INTO "StockMovement" ("batchId","batchCode","productId","packId","kind","delta","quantityAfter","statusAfter") SELECT "id","batchCode","productId","packId",'opening',"qty","qty","status" FROM "ProductBatch";
CREATE FUNCTION dhara_stock_movement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text; d integer; b "ProductBatch"%ROWTYPE; q integer;
BEGIN
 IF TG_OP='DELETE' THEN b:=OLD; d:=-OLD."qty"; q:=0; k:='removed';
 ELSIF TG_OP='INSERT' THEN b:=NEW; d:=NEW."qty"; q:=NEW."qty"; k:='received';
 ELSE b:=NEW; d:=NEW."qty"-OLD."qty"; q:=NEW."qty";
 IF d=0 AND NEW."status"=OLD."status" THEN RETURN NEW; END IF;
 k:=COALESCE(NULLIF(current_setting('dhara.stock_kind',true),''),CASE WHEN d=0 THEN 'status_change' ELSE 'unclassified_adjustment' END);
 END IF;
 INSERT INTO "StockMovement" ("batchId","batchCode","productId","packId","kind","delta","quantityAfter","statusAfter","reference","note") VALUES (b."id",b."batchCode",b."productId",b."packId",k,d,q,b."status",NULLIF(current_setting('dhara.stock_reference',true),''),b."note");
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER dhara_stock_movement_trigger AFTER INSERT OR UPDATE OR DELETE ON "ProductBatch" FOR EACH ROW EXECUTE FUNCTION dhara_stock_movement();
CREATE FUNCTION dhara_item_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "OrderItemCost" ("itemId","orderId","productId","qty","unitCostPaise") SELECT NEW."id",NEW."orderId",NEW."productId",NEW."qty",r."unitCostPaise" FROM "StockReceipt" r WHERE r."batchId"=NEW."batchId";
 RETURN NEW;
END $$;
CREATE TRIGGER dhara_item_cost_trigger AFTER INSERT ON "OrderItem" FOR EACH ROW EXECUTE FUNCTION dhara_item_cost();
