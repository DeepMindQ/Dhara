CREATE TABLE "ExecutiveReportSchedule" ("id" TEXT PRIMARY KEY,"ownerId" TEXT NOT NULL,"name" TEXT NOT NULL,"cadence" TEXT NOT NULL CHECK ("cadence" IN ('daily','weekly','monthly')),"active" BOOLEAN NOT NULL DEFAULT true,"revision" INTEGER NOT NULL DEFAULT 1,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "ExecutiveReportRun" ("id" TEXT PRIMARY KEY,"scheduleId" TEXT NOT NULL REFERENCES "ExecutiveReportSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"fromDay" TEXT NOT NULL,"toDay" TEXT NOT NULL,"snapshot" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "ExecutiveReportSchedule_active_idx" ON "ExecutiveReportSchedule"("active");
CREATE UNIQUE INDEX "ExecutiveReportRun_scheduleId_fromDay_toDay_key" ON "ExecutiveReportRun"("scheduleId","fromDay","toDay");
CREATE INDEX "ExecutiveReportRun_createdAt_idx" ON "ExecutiveReportRun"("createdAt");
