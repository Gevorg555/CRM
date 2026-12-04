-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "lastContactAt" TIMESTAMP(3),
ADD COLUMN     "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "listId" TEXT;

-- CreateTable
CREATE TABLE "CallList" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "CallList_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Lead_statusChangedAt_idx" ON "Lead"("statusChangedAt");

-- CreateIndex
CREATE INDEX "Lead_lastContactAt_idx" ON "Lead"("lastContactAt");

-- CreateIndex
CREATE INDEX "Task_listId_idx" ON "Task"("listId");

-- AddForeignKey
ALTER TABLE "CallList" ADD CONSTRAINT "CallList_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CallList"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: Status seit = letzter Statuswechsel, sonst Anlagedatum
UPDATE "Lead" l SET "statusChangedAt" = COALESCE(
  (SELECT MAX(a."createdAt") FROM "Activity" a
    WHERE a."leadId" = l."id" AND a."type" = 'STATUS' AND a."note" LIKE '%→%'),
  l."createdAt");

-- Backfill: letzter Kontakt = letzte Aktivität mit Kontakt (Anruf, E-Mail, Meeting)
UPDATE "Lead" l SET "lastContactAt" =
  (SELECT MAX(a."createdAt") FROM "Activity" a
    WHERE a."leadId" = l."id" AND a."type" IN ('KONTAKTIERT', 'EMAIL', 'MEETING'));
