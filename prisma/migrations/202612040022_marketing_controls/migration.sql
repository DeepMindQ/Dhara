ALTER TABLE "User" ADD COLUMN "marketingOptIn" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "marketingConsentAt" TIMESTAMP(3);
CREATE TABLE "MarketingConsentEvent" ("id" TEXT PRIMARY KEY,"userId" TEXT NOT NULL,"granted" BOOLEAN NOT NULL,"policyVersion" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "MarketingConsentEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "MarketingConsentEvent_userId_createdAt_idx" ON "MarketingConsentEvent"("userId","createdAt");
CREATE TABLE "MarketingCampaign" ("id" TEXT PRIMARY KEY,"name" TEXT NOT NULL,"channel" TEXT NOT NULL,"couponCode" TEXT NOT NULL,"startsAt" TIMESTAMP(3) NOT NULL,"endsAt" TIMESTAMP(3) NOT NULL,"spendPaise" INTEGER CHECK ("spendPaise">=0),"active" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX "MarketingCampaign_couponCode_key" ON "MarketingCampaign"("couponCode");
