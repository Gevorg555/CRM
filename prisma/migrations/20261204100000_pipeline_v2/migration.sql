-- Pipeline v2: neue Phasen, Quellen, Kontakt-Ergebnisse, Farbtyp, Sperre

-- Neue Status-Werte (bestehende Werte bleiben erhalten)
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'NEU' BEFORE 'SETTING';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'OPENING' BEFORE 'SETTING';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'UNQUALIFIZIERT';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'BLACKLIST';

-- Neue Kontakt-Ergebnisse
ALTER TYPE "ContactOutcome" ADD VALUE IF NOT EXISTS 'ERREICHT' BEFORE 'NICHT_ERREICHT';
ALTER TYPE "ContactOutcome" ADD VALUE IF NOT EXISTS 'ENTSCHEIDER_ERREICHT' BEFORE 'NICHT_ERREICHT';
ALTER TYPE "ContactOutcome" ADD VALUE IF NOT EXISTS 'BLACKLIST';

-- Quellen: "Kaltakquise" entfällt und wird zu "Recherche / Scraping"
CREATE TYPE "LeadSource_new" AS ENUM ('EMPFEHLUNG', 'MESSE', 'WEBSITE', 'RECHERCHE', 'NETZWERK', 'SONSTIGES');
ALTER TABLE "Lead" ALTER COLUMN "source" TYPE "LeadSource_new" USING (
  CASE "source"::text WHEN 'KALTAKQUISE' THEN 'RECHERCHE' ELSE "source"::text END
)::"LeadSource_new";
DROP TYPE "LeadSource";
ALTER TYPE "LeadSource_new" RENAME TO "LeadSource";

-- "Empfohlen von" wird allgemeines Detailfeld zur Quelle
ALTER TABLE "Lead" RENAME COLUMN "referredBy" TO "sourceDetail";

-- Farbtyp und Sperre
CREATE TYPE "ColorType" AS ENUM ('ROT', 'GELB', 'GRUEN', 'BLAU');
ALTER TABLE "Lead" ADD COLUMN "colorType" "ColorType";
ALTER TABLE "Lead" ADD COLUMN "blockedUntil" TIMESTAMP(3);
