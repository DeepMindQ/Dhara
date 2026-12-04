CREATE TABLE "EmailOutbox" (
"id" TEXT NOT NULL PRIMARY KEY,"recipient" TEXT NOT NULL,"templateKey" TEXT NOT NULL,
"subject" TEXT NOT NULL,"html" TEXT NOT NULL,"sender" TEXT,"status" TEXT NOT NULL DEFAULT 'pending',
"attempts" INTEGER NOT NULL DEFAULT 0,"nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"firstAttemptAt" TIMESTAMP(3),"claimedAt" TIMESTAMP(3),"claimToken" TEXT,"providerId" TEXT,"lastError" TEXT,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"sentAt" TIMESTAMP(3));
CREATE INDEX "EmailOutbox_status_nextAttemptAt_idx" ON "EmailOutbox"("status","nextAttemptAt");
