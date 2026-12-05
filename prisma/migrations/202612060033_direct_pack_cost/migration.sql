-- Current private retail pack costs; historical snapshots are not changed.
CREATE TABLE "ProductPackCost" (
 "productId" TEXT NOT NULL, "packId" TEXT NOT NULL,
 "unitCostPaise" INTEGER CHECK ("unitCostPaise" >= 0),
 PRIMARY KEY ("productId","packId"),
 CONSTRAINT "ProductPackCost_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE OR REPLACE FUNCTION dhara_item_cost() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE configured integer; has_config boolean;
BEGIN
 SELECT c."unitCostPaise",true INTO configured,has_config
 FROM "ProductBatch" b JOIN "ProductPackCost" c ON c."productId"=b."productId" AND c."packId"=b."packId"
 WHERE b."id"=NEW."batchId" AND b."productId"=NEW."productId";
 IF has_config THEN
   IF configured IS NOT NULL THEN
     INSERT INTO "OrderItemCost" ("itemId","orderId","productId","qty","unitCostPaise") VALUES (NEW."id",NEW."orderId",NEW."productId",NEW."qty",configured);
   END IF;
 ELSE
   INSERT INTO "OrderItemCost" ("itemId","orderId","productId","qty","unitCostPaise") SELECT NEW."id",NEW."orderId",NEW."productId",NEW."qty",r."unitCostPaise" FROM "StockReceipt" r WHERE r."batchId"=NEW."batchId";
 END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION dhara_remove_obsolete_pack_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."packs" IS DISTINCT FROM OLD."packs" THEN
 DELETE FROM "ProductPackCost" c WHERE c."productId"=NEW."id" AND NOT EXISTS
 (SELECT 1 FROM jsonb_array_elements(NEW."packs"::jsonb) p WHERE p->>'id'=c."packId");
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dhara_remove_obsolete_pack_cost_trigger AFTER UPDATE OF "packs" ON "Product" FOR EACH ROW EXECUTE FUNCTION dhara_remove_obsolete_pack_cost();
