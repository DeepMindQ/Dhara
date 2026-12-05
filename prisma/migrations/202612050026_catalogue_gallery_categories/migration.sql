ALTER TABLE "Product" ADD COLUMN "gallery" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "ProductCategory" ("key" TEXT NOT NULL PRIMARY KEY,"label" TEXT NOT NULL,"description" TEXT NOT NULL DEFAULT '',"sortOrder" INTEGER NOT NULL DEFAULT 50,"active" BOOLEAN NOT NULL DEFAULT true,"revision" INTEGER NOT NULL DEFAULT 1,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO "ProductCategory" ("key","label","sortOrder") VALUES ('oils','Cold-Pressed Oils',10),('ghee','Bilona Ghee',20),('sweeteners','Honey & Sweeteners',30),('pantry','Pantry',40);
INSERT INTO "ProductCategory" ("key","label") SELECT DISTINCT "category","category" FROM "Product" ON CONFLICT ("key") DO NOTHING;
CREATE INDEX "Product_category_isActive_idx" ON "Product"("category","isActive");
ALTER TABLE "ProductCategory" ALTER COLUMN "updatedAt" DROP DEFAULT;
