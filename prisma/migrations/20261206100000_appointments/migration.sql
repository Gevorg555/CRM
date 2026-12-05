-- CreateEnum
CREATE TYPE "AppointmentType" AS ENUM ('QC', 'SC');

-- CreateEnum
CREATE TYPE "AppointmentResult" AS ENUM ('GEFUEHRT', 'NO_SHOW', 'ABGESAGT');

-- CreateEnum
CREATE TYPE "AppointmentNext" AS ENUM ('UNQUALIFIZIERT', 'FOLLOW_UP', 'SC_VEREINBART', 'CLOSING', 'VERLOREN');

-- AlterTable
ALTER TABLE "Activity" ADD COLUMN     "reach" "ContactOutcome";

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" "AppointmentType" NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "bookedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "result" "AppointmentResult",
    "next" "AppointmentNext",
    "resultAt" TIMESTAMP(3),
    "taskId" TEXT,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_taskId_key" ON "Appointment"("taskId");

-- CreateIndex
CREATE INDEX "Appointment_leadId_idx" ON "Appointment"("leadId");

-- CreateIndex
CREATE INDEX "Appointment_scheduledAt_idx" ON "Appointment"("scheduledAt");

-- CreateIndex
CREATE INDEX "Appointment_createdAt_idx" ON "Appointment"("createdAt");

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_bookedById_fkey" FOREIGN KEY ("bookedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- "Erreicht?"-Werte aus outcome in das neue Feld reach verschieben
UPDATE "Activity" SET "reach" = "outcome", "outcome" = NULL
WHERE "outcome" IN ('NICHT_ERREICHT', 'VORZIMMER', 'ENTSCHEIDER_NICHT_VOR_ORT', 'ERREICHT', 'ENTSCHEIDER_ERREICHT');

-- Ein vereinbarter Termin heißt: Entscheider erreicht
UPDATE "Activity" SET "reach" = 'ENTSCHEIDER_ERREICHT'
WHERE "outcome" IN ('TERMIN_SETTING', 'TERMIN_CLOSING') AND "reach" IS NULL;

-- Offene Termin-Aufgaben als Termine übernehmen
INSERT INTO "Appointment" ("id", "leadId", "type", "scheduledAt", "bookedById", "createdAt", "taskId")
SELECT gen_random_uuid()::text, t."leadId",
  CASE WHEN t."title" LIKE 'Erstgespräch (QC):%' OR t."title" LIKE 'Setting-Termin:%' THEN 'QC' ELSE 'SC' END::"AppointmentType",
  t."dueDate", t."createdById", t."createdAt", t."id"
FROM "Task" t
WHERE t."done" = false AND t."leadId" IS NOT NULL
  AND (t."title" LIKE 'Erstgespräch (QC):%' OR t."title" LIKE 'Setting-Termin:%'
    OR t."title" LIKE 'Zweitgespräch (SC):%' OR t."title" LIKE 'Closing-Termin:%');
