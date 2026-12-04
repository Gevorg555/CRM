-- Separate Migration, da neue Enum-Werte erst nach COMMIT nutzbar sind
ALTER TABLE "Lead" ALTER COLUMN "status" SET DEFAULT 'NEU';
CREATE INDEX IF NOT EXISTS "Lead_blockedUntil_idx" ON "Lead"("blockedUntil");
