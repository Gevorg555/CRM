import type { Activity, Appointment } from "@prisma/client";
import { berlinYmd } from "./format";

/** Kennzahlen wie im Tracking-Sheet (ohne Short Story / Bedarfsanalyse / Pitch und ohne FB) */
export const STAT_GROUPS = [
  {
    title: "Cold Calling",
    cols: [
      ["brutto", "Brutto Anwahlen"],
      ["erreicht", "Erreichte Personen"],
      ["vz", "An VZ gescheitert"],
      ["entscheider", "Erreichte Entscheider"],
      ["qcVereinbart", "QC vereinbart"],
    ],
  },
  {
    title: "Qualify",
    cols: [
      ["qcKalender", "QC im Kalender"],
      ["qcGefuehrt", "QC geführt"],
      ["qcUnq", "Unqualifiziert"],
      ["qcNoShow", "No-Show"],
      ["qcAbgesagt", "Abgesagt"],
      ["qcFollow", "QC Follow-Up"],
      ["scTerminiert", "SC terminiert"],
    ],
  },
  {
    title: "Closing",
    cols: [
      ["scKalender", "SC im Kalender"],
      ["scGefuehrt", "SC geführt"],
      ["scNoShow", "SC No-Show"],
      ["scAbgesagt", "SC Abgesagt"],
      ["scFollow", "SC Follow-Up"],
      ["closing", "Closing"],
    ],
  },
] as const;

export type StatKey = (typeof STAT_GROUPS)[number]["cols"][number][0];
export type Stats = Record<StatKey, number>;
export const STAT_KEYS = STAT_GROUPS.flatMap((g) => g.cols.map((c) => c[0])) as StatKey[];

export function emptyStats(): Stats {
  return Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Stats;
}

type Act = Pick<Activity, "createdAt" | "reach" | "outcome">;
type Appt = Pick<Appointment, "type" | "createdAt" | "scheduledAt" | "result" | "next">;

/**
 * Zählt Anrufe (Activity vom Typ KONTAKTIERT) und Termine pro Berliner Kalendertag.
 * Anrufe zählen am Tag des Anrufs, "QC vereinbart" am Tag der Vereinbarung,
 * alles rund um den Termin (im Kalender, geführt, No-Show …) am Tag des Termins.
 */
export function statsByDay(calls: Act[], appts: Appt[]) {
  const days = new Map<string, Stats>();
  const day = (d: Date) => {
    const k = berlinYmd(d);
    if (!days.has(k)) days.set(k, emptyStats());
    return days.get(k)!;
  };

  for (const c of calls) {
    const s = day(c.createdAt);
    s.brutto++;
    // Erreicht = jemand hat abgenommen (auch Vorzimmer); ohne "Erreicht?" zählt ein Gesprächsergebnis als erreicht
    if (c.reach ? c.reach !== "NICHT_ERREICHT" : !!c.outcome) s.erreicht++;
    if (c.reach === "VORZIMMER") s.vz++;
    if (c.reach === "ENTSCHEIDER_ERREICHT") s.entscheider++;
    // Direkt am Telefon vereinbarter SC (ohne vorherigen QC)
    if (c.outcome === "TERMIN_CLOSING") s.scTerminiert++;
  }

  for (const a of appts) {
    if (a.type === "QC") {
      day(a.createdAt).qcVereinbart++;
      const s = day(a.scheduledAt);
      s.qcKalender++;
      if (a.result === "GEFUEHRT") s.qcGefuehrt++;
      if (a.result === "NO_SHOW") s.qcNoShow++;
      if (a.result === "ABGESAGT") s.qcAbgesagt++;
      if (a.next === "UNQUALIFIZIERT") s.qcUnq++;
      if (a.next === "FOLLOW_UP") s.qcFollow++;
      if (a.next === "SC_VEREINBART") s.scTerminiert++;
    } else {
      const s = day(a.scheduledAt);
      s.scKalender++;
      if (a.result === "GEFUEHRT") s.scGefuehrt++;
      if (a.result === "NO_SHOW") s.scNoShow++;
      if (a.result === "ABGESAGT") s.scAbgesagt++;
      if (a.next === "FOLLOW_UP") s.scFollow++;
      if (a.next === "CLOSING") s.closing++;
    }
  }
  return days;
}

export function sumStats(list: Stats[]) {
  const t = emptyStats();
  for (const s of list) for (const k of STAT_KEYS) t[k] += s[k];
  return t;
}

/** Quoten wie im Sheet: [Bezeichnung, Zähler, Nenner] */
export const QUOTES: { title: string; rows: [string, StatKey, StatKey][] }[] = [
  {
    title: "Cold Calling",
    rows: [
      ["Brutto Anwahlen → QC", "qcVereinbart", "brutto"],
      ["Brutto Anwahlen → Erreichte Personen", "erreicht", "brutto"],
      ["Erreichte Personen → Entscheider", "entscheider", "erreicht"],
      ["Erreichte Personen → am VZ gescheitert", "vz", "erreicht"],
      ["Entscheider → QC", "qcVereinbart", "entscheider"],
    ],
  },
  {
    title: "Qualify",
    rows: [
      ["QC geführt → SC", "scTerminiert", "qcGefuehrt"],
      ["QC geführt → Unqualifiziert", "qcUnq", "qcGefuehrt"],
      ["QC geführt → Follow-Up", "qcFollow", "qcGefuehrt"],
      ["No-Show-Rate QC", "qcNoShow", "qcKalender"],
      ["Absage-Rate QC", "qcAbgesagt", "qcKalender"],
    ],
  },
  {
    title: "Closing",
    rows: [
      ["SC geführt → Closing", "closing", "scGefuehrt"],
      ["SC geführt → Follow-Up", "scFollow", "scGefuehrt"],
      ["No-Show-Rate SC", "scNoShow", "scKalender"],
      ["Absage-Rate SC", "scAbgesagt", "scKalender"],
    ],
  },
];

export const FUNNEL: [string, StatKey][] = [
  ["Brutto Anwahlen", "brutto"],
  ["Erreichte Personen", "erreicht"],
  ["Entscheider erreicht", "entscheider"],
  ["QC vereinbart", "qcVereinbart"],
  ["QC geführt", "qcGefuehrt"],
  ["SC terminiert", "scTerminiert"],
  ["SC geführt", "scGefuehrt"],
  ["Closing", "closing"],
];

export function pct(a: number, b: number) {
  return b ? `${((a / b) * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %` : "–";
}
