import type {
  ActivityType,
  AppointmentNext,
  AppointmentResult,
  AppointmentType,
  AgeRange,
  ColorType,
  ContactOutcome,
  CoreBusiness,
  LeadSource,
  LeadStatus,
} from "@prisma/client";

export const STATUS_LABELS: Record<LeadStatus, string> = {
  NEU: "Neu",
  OPENING: "In Ansprache",
  SETTING: "Erstgespräch (QC)",
  CLOSING: "Zweitgespräch (SC)",
  ABGESCHLOSSEN: "Abgeschlossen",
  VERLOREN: "Verloren",
  UNQUALIFIZIERT: "Unqualifiziert",
  BLACKLIST: "Blacklist",
};

export const STATUS_HINTS: Record<LeadStatus, string> = {
  NEU: "Noch nie kontaktiert",
  OPENING: "Kontaktversuche laufen, noch kein Termin",
  SETTING: "Erstgespräch (QC) vereinbart bzw. geführt",
  CLOSING: "Zweitgespräch (SC) vereinbart bzw. geführt",
  ABGESCHLOSSEN: "Kunde gewonnen",
  VERLOREN: "Hätte gepasst, will aber nicht",
  UNQUALIFIZIERT: "Passt nicht zu uns",
  BLACKLIST: "Darf nicht mehr kontaktiert werden",
};

/**
 * Die Hauptphasen in Reihenfolge – der Rest sind Ausgänge.
 * Hinweis: Die internen Werte heißen aus historischen Gründen noch
 * OPENING / SETTING / CLOSING – angezeigt werden In Ansprache / Erstgespräch / Zweitgespräch.
 */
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

/** Zeitraum-Filter "Status seit mehr als …" / "Letzter Kontakt vor mehr als …" (in Tagen) */
export const AGE_FILTER_OPTIONS = [
  { days: 7, label: "1 Woche" },
  { days: 30, label: "1 Monat" },
  { days: 91, label: "3 Monaten" },
  { days: 182, label: "6 Monaten" },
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
  KONTAKTIERT: "Kontakt",
  EMAIL: "E-Mail",
  MEETING: "Termin",
  NOTIZ: "Notiz",
  STATUS: "Status",
};

export const ACTIVITY_ICONS: Record<ActivityType, string> = {
  KONTAKTIERT: "📞",
  EMAIL: "✉️",
  MEETING: "🤝",
  NOTIZ: "📝",
  STATUS: "🔀",
};

/** Reihenfolge = Reihenfolge der Buttons im Eintrag-Formular */
export const OUTCOME_LABELS: Record<ContactOutcome, string> = {
  NICHT_ERREICHT: "Nicht erreicht / Mailbox",
  VORZIMMER: "An Vorzimmer gescheitert",
  ENTSCHEIDER_NICHT_VOR_ORT: "Entscheider nicht vor Ort",
  ERREICHT: "Erreicht",
  ENTSCHEIDER_ERREICHT: "Entscheider erreicht",
  RUECKRUF: "Rückruf vereinbart",
  EMAIL_GESENDET: "E-Mail geschickt",
  KEIN_INTERESSE: "Kein Interesse",
  TERMIN_SETTING: "Erstgespräch vereinbart (QC)",
  TERMIN_CLOSING: "Zweitgespräch vereinbart (SC)",
  BLACKLIST: "Blacklist (nicht mehr kontaktieren)",
};

/** Kurze Beschriftungen für die Chips im Eintrag-Formular, in zwei Gruppen */
export const OUTCOME_GROUPS: { label: string; items: { k: ContactOutcome; short: string }[] }[] = [
  {
    label: "Erreicht?",
    items: [
      { k: "NICHT_ERREICHT", short: "Nicht erreicht" },
      { k: "VORZIMMER", short: "Vorzimmer" },
      { k: "ENTSCHEIDER_NICHT_VOR_ORT", short: "Entscheider nicht da" },
      { k: "ERREICHT", short: "Erreicht" },
      { k: "ENTSCHEIDER_ERREICHT", short: "Entscheider erreicht" },
    ],
  },
  {
    label: "Ergebnis",
    items: [
      { k: "RUECKRUF", short: "Rückruf" },
      { k: "KEIN_INTERESSE", short: "Kein Interesse" },
      { k: "TERMIN_SETTING", short: "QC vereinbart" },
      { k: "TERMIN_CLOSING", short: "SC vereinbart" },
      { k: "EMAIL_GESENDET", short: "E-Mail geschickt" },
      { k: "BLACKLIST", short: "Blacklist" },
    ],
  },
];

/** Werte der Zeile "Erreicht?" (Feld reach) – der Rest ist "Ergebnis" (Feld outcome) */
export const REACH_VALUES: ContactOutcome[] = ["NICHT_ERREICHT", "VORZIMMER", "ENTSCHEIDER_NICHT_VOR_ORT", "ERREICHT", "ENTSCHEIDER_ERREICHT"];

export const APPOINTMENT_LABELS: Record<AppointmentType, string> = { QC: "Erstgespräch (QC)", SC: "Zweitgespräch (SC)" };
export const RESULT_LABELS: Record<AppointmentResult, string> = { GEFUEHRT: "Geführt", NO_SHOW: "No-Show", ABGESAGT: "Abgesagt" };
export const NEXT_LABELS: Record<AppointmentNext, string> = {
  UNQUALIFIZIERT: "Unqualifiziert",
  FOLLOW_UP: "Follow-Up",
  SC_VEREINBART: "SC vereinbart",
  CLOSING: "Closing (gewonnen)",
  VERLOREN: "Verloren",
};
/** Mögliche nächste Schritte nach einem geführten Termin */
export const NEXT_OPTIONS: Record<AppointmentType, AppointmentNext[]> = {
  QC: ["SC_VEREINBART", "FOLLOW_UP", "UNQUALIFIZIERT", "VERLOREN"],
  SC: ["CLOSING", "FOLLOW_UP", "VERLOREN"],
};

/** Ergebnisse, bei denen eine Wiedervorlage / ein Termin Pflicht ist */
export const OUTCOMES_NEED_DATE: ContactOutcome[] = ["RUECKRUF", "TERMIN_SETTING", "TERMIN_CLOSING"];

export function entries<K extends string>(rec: Record<K, string>) {
  return Object.entries(rec) as [K, string][];
}
