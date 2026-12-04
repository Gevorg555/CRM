import type {
  ActivityType,
  AgeRange,
  ColorType,
  ContactOutcome,
  CoreBusiness,
  LeadSource,
  LeadStatus,
} from "@prisma/client";

export const STATUS_LABELS: Record<LeadStatus, string> = {
  NEU: "Neu",
  OPENING: "Opening",
  SETTING: "Setting",
  CLOSING: "Closing",
  ABGESCHLOSSEN: "Abgeschlossen",
  VERLOREN: "Verloren",
  UNQUALIFIZIERT: "Unqualifiziert",
  BLACKLIST: "Blacklist",
};

export const STATUS_HINTS: Record<LeadStatus, string> = {
  NEU: "Noch nie kontaktiert",
  OPENING: "Kontaktversuche laufen, noch kein Termin",
  SETTING: "Setting-Termin vereinbart",
  CLOSING: "Closing-Termin vereinbart",
  ABGESCHLOSSEN: "Kunde gewonnen",
  VERLOREN: "Hätte gepasst, will aber nicht",
  UNQUALIFIZIERT: "Passt nicht zu uns",
  BLACKLIST: "Darf nicht mehr kontaktiert werden",
};

/** Die Hauptphasen in Reihenfolge – der Rest sind Ausgänge */
export const PIPELINE_STAGES: LeadStatus[] = ["NEU", "OPENING", "SETTING", "CLOSING", "ABGESCHLOSSEN"];
export const EXIT_STAGES: LeadStatus[] = ["VERLOREN", "UNQUALIFIZIERT", "BLACKLIST"];
/** Phasen, in denen ein Lead aktiv bearbeitet wird */
export const ACTIVE_STAGES: LeadStatus[] = ["NEU", "OPENING", "SETTING", "CLOSING"];

export const STATUS_COLORS: Record<LeadStatus, string> = {
  NEU: "bg-violet-100 text-violet-800 ring-violet-200",
  OPENING: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  SETTING: "bg-sky-100 text-sky-800 ring-sky-200",
  CLOSING: "bg-amber-100 text-amber-800 ring-amber-200",
  ABGESCHLOSSEN: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  VERLOREN: "bg-zinc-100 text-zinc-600 ring-zinc-200",
  UNQUALIFIZIERT: "bg-stone-100 text-stone-600 ring-stone-200",
  BLACKLIST: "bg-red-100 text-red-800 ring-red-300",
};

export const SOURCE_LABELS: Record<LeadSource, string> = {
  EMPFEHLUNG: "Empfehlung",
  MESSE: "Messe",
  WEBSITE: "Website / Inbound",
  RECHERCHE: "Recherche / Scraping",
  NETZWERK: "Netzwerk / LinkedIn",
  SONSTIGES: "Sonstiges",
};

/** Beschriftung des Detailfelds je Quelle */
export const SOURCE_DETAIL_LABELS: Record<LeadSource, string> = {
  EMPFEHLUNG: "Empfohlen von",
  MESSE: "Name der Messe",
  WEBSITE: "Welche Seite / welches Formular?",
  RECHERCHE: "Woher genau? (z. B. Google Maps München)",
  NETZWERK: "Über wen / welche Plattform?",
  SONSTIGES: "Details",
};

export const COLOR_LABELS: Record<ColorType, string> = {
  ROT: "Rot",
  GELB: "Gelb",
  GRUEN: "Grün",
  BLAU: "Blau",
};

export const COLOR_HINTS: Record<ColorType, string> = {
  ROT: "direkt, ergebnisorientiert",
  GELB: "kommunikativ, begeisterungsfähig",
  GRUEN: "ruhig, beziehungsorientiert",
  BLAU: "analytisch, detailorientiert",
};

export const COLOR_DOTS: Record<ColorType, string> = {
  ROT: "bg-red-500",
  GELB: "bg-yellow-400",
  GRUEN: "bg-green-500",
  BLAU: "bg-blue-500",
};

export const BLOCK_OPTIONS = [
  { days: 7, label: "1 Woche" },
  { days: 30, label: "1 Monat" },
  { days: 182, label: "6 Monate" },
  { days: 365, label: "1 Jahr" },
] as const;

export const CORE_BUSINESS_LABELS: Record<CoreBusiness, string> = {
  WEG_VERWALTUNG: "WEG-Verwaltung",
  MIETVERWALTUNG: "Mietverwaltung",
  SE_VERWALTUNG: "SE-Verwaltung",
  MAKLER: "Maklertätigkeit",
  SONSTIGES: "Sonstiges",
};

export const AGE_LABELS: Record<AgeRange, string> = {
  A18_29: "18–29",
  A30_39: "30–39",
  A40_49: "40–49",
  A50_59: "50–59",
  A60_PLUS: "60+",
};

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  KONTAKTIERT: "Kontaktiert (Anruf)",
  EMAIL: "E-Mail",
  MEETING: "Meeting",
  NOTIZ: "Notiz",
  STATUS: "Änderung",
};

export const ACTIVITY_ICONS: Record<ActivityType, string> = {
  KONTAKTIERT: "📞",
  EMAIL: "✉️",
  MEETING: "🤝",
  NOTIZ: "📝",
  STATUS: "🔀",
};

export const OUTCOME_LABELS: Record<ContactOutcome, string> = {
  ERREICHT: "Erreicht",
  ENTSCHEIDER_ERREICHT: "Entscheider erreicht",
  NICHT_ERREICHT: "Nicht erreicht / Mailbox",
  VORZIMMER: "An Vorzimmer gescheitert",
  ENTSCHEIDER_NICHT_VOR_ORT: "Entscheider nicht vor Ort",
  RUECKRUF: "Rückruf vereinbart",
  KEIN_INTERESSE: "Kein Interesse",
  TERMIN_SETTING: "Termin vereinbart (Setting)",
  TERMIN_CLOSING: "Termin vereinbart (Closing)",
  BLACKLIST: "Blacklist (nicht mehr kontaktieren)",
};

export function entries<K extends string>(rec: Record<K, string>) {
  return Object.entries(rec) as [K, string][];
}
