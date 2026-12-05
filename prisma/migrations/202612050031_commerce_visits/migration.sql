CREATE TABLE "CommerceVisit" ("id" TEXT PRIMARY KEY,"channel" TEXT NOT NULL,"startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"viewedAt" TIMESTAMP(3),"basketAt" TIMESTAMP(3),"checkoutAt" TIMESTAMP(3), CHECK ("channel" IN ('direct','search','social','email','whatsapp','paid','referral','other')));
CREATE TABLE "CommerceVisitOrder" ("orderId" TEXT PRIMARY KEY,"visitId" TEXT NOT NULL REFERENCES "CommerceVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "CommerceVisit_startedAt_idx" ON "CommerceVisit"("startedAt");
CREATE INDEX "CommerceVisitOrder_visitId_idx" ON "CommerceVisitOrder"("visitId");
