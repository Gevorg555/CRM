import type { AgeRange, ColorType, CoreBusiness, LeadSource, LeadStatus } from "@prisma/client";
import type { ImportRow } from "./import-fields";
import { leadSchema } from "./lead-input";

const lc = (s?: string) => (s ?? "").trim().toLowerCase();

export function mapSource(v?: string): LeadSource | "" {
  const s = lc(v);
  if (!s) return "";
  if (s.includes("empfehl") || s.includes("referral")) return "EMPFEHLUNG";
  if (s.includes("messe") || s.includes("expo")) return "MESSE";
  if (s.includes("linkedin") || s.includes("xing") || s.includes("netzwerk")) return "NETZWERK";
  if (["scrap", "recherche", "google", "maps", "liste", "verzeichnis", "kalt", "cold", "claude"].some((k) => s.includes(k)))
    return "RECHERCHE";
  if (s.includes("web") || s.includes("online") || s.includes("formular") || s.includes("inbound")) return "WEBSITE";
  return "SONSTIGES";
}

export function mapStatus(v?: string): LeadStatus | undefined {
  const s = lc(v);
  if (!s) return undefined;
  if (s.includes("blacklist") || s.includes("sperr")) return "BLACKLIST";
  if (s.includes("unqualif")) return "UNQUALIFIZIERT";
  if (s.includes("closing") || s.includes("zweitgespr") || s === "sc") return "CLOSING";
  if (s.includes("setting") || s.includes("erstgespr") || s === "qc") return "SETTING";
  if (s.includes("opening") || s.includes("kontaktiert") || s.includes("ansprache")) return "OPENING";
  if (s.includes("abgeschlossen") || s.includes("gewonnen") || s.includes("kunde") || s.includes("won")) return "ABGESCHLOSSEN";
  if (s.includes("verloren") || s.includes("kein interesse") || s.includes("lost")) return "VERLOREN";
  return "NEU";
}

export function mapCoreBusiness(v?: string): CoreBusiness[] {
  const parts = lc(v).split(/[,;/|+]|\bund\b/).map((p) => p.trim()).filter(Boolean);
  const out = new Set<CoreBusiness>();
  for (const p of parts) {
    if (p.includes("weg")) out.add("WEG_VERWALTUNG");
    else if (p.includes("miet")) out.add("MIETVERWALTUNG");
    else if (p.includes("sev") || p.includes("se-") || p.includes("sondereigentum") || p === "se") out.add("SE_VERWALTUNG");
    else if (p.includes("makl")) out.add("MAKLER");
    else if (p.includes("verwalt")) out.add("WEG_VERWALTUNG");
    else out.add("SONSTIGES");
  }
  return [...out];
}

export function mapAge(v?: string): AgeRange | "" {
  const m = lc(v).match(/\d+/);
  if (!m) return "";
  const n = Number(m[0]);
  if (n < 18) return "";
  if (n < 30) return "A18_29";
  if (n < 40) return "A30_39";
  if (n < 50) return "A40_49";
  if (n < 60) return "A50_59";
  return "A60_PLUS";
}

export function mapColor(v?: string): ColorType | "" {
  const s = lc(v);
  if (s.startsWith("rot") || s === "red") return "ROT";
  if (s.startsWith("gelb") || s === "yellow") return "GELB";
  if (s.startsWith("grün") || s.startsWith("gruen") || s === "green") return "GRUEN";
  if (s.startsWith("blau") || s === "blue") return "BLAU";
  return "";
}

function splitName(full?: string) {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: "", lastName: parts[0] };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1] };
}

/** Wandelt eine CSV-Zeile in validierte Lead-Daten um. */
export function parseImportRow(row: ImportRow) {
  const fromFull = splitName(row.fullName);
  const contact2 = splitName(row.contact2Name);
  const source = mapSource(row.source) || (row.sourceDetail?.trim() ? "SONSTIGES" : "");
  const result = leadSchema.safeParse({
    company: row.company ?? "",
    firstName: row.firstName ?? fromFull.firstName,
    lastName: row.lastName ?? fromFull.lastName,
    position: row.position ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    contact2FirstName: contact2.firstName,
    contact2LastName: contact2.lastName,
    contact2Position: row.contact2Position ?? "",
    contact2Phone: row.contact2Phone ?? "",
    contact2Email: row.contact2Email ?? "",
    website: row.website ?? "",
    street: row.street ?? "",
    zip: row.zip ?? "",
    city: row.city ?? "",
    source,
    sourceDetail: row.sourceDetail ?? "",
    status: mapStatus(row.status),
    coreBusiness: mapCoreBusiness(row.coreBusiness),
    employeeCount: row.employeeCount ?? "",
    propertyCount: row.propertyCount ?? "",
    unitCount: row.unitCount ?? "",
    ageRange: mapAge(row.ageRange),
    colorType: mapColor(row.colorType),
    ownerId: "",
  });
  return { result, note: row.note?.trim() || null };
}
