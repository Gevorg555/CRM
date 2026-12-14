import type { Prisma } from "@prisma/client";
import { AgeRange, ColorType, CoreBusiness, LeadSource, LeadStatus } from "@prisma/client";
import { ACTIVE_STAGES } from "./labels";

type SP = Record<string, string | undefined | null>;

function pick<T extends string>(v: string | undefined | null, allowed: Record<string, T>) {
  return v && (Object.values(allowed) as string[]).includes(v) ? (v as T) : undefined;
}

const DAY = 24 * 60 * 60 * 1000;
function daysAgo(v: string | undefined | null) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= 3650 ? new Date(Date.now() - n * DAY) : undefined;
}

/** Filter-Parameter, die Liste, Export und Verteilung gemeinsam verstehen */
export const FILTER_KEYS = ["q", "status", "cb", "age", "source", "owner", "color", "due", "since", "contact"] as const;

/** Gemeinsame Filterlogik für Lead-Liste, CSV-Export und Verteilung. */
export function leadWhere(sp: SP, today: { start: Date; end: Date }): Prisma.LeadWhereInput {
  const q = sp.q?.trim();
  const status = sp.status === "ACTIVE" ? "ACTIVE" : pick(sp.status, LeadStatus);
  const cb = pick(sp.cb, CoreBusiness);
  const age = pick(sp.age, AgeRange);
  const source = pick(sp.source, LeadSource);
  const color = pick(sp.color, ColorType);
  const owner = sp.owner || undefined;
  const open = { done: false };

  const and: Prisma.LeadWhereInput[] = [];
  // Ohne Status-Filter wird die Blacklist ausgeblendet
  if (!status) and.push({ status: { not: "BLACKLIST" } });
  else if (status === "ACTIVE") and.push({ status: { in: ACTIVE_STAGES } });
  else and.push({ status });

  if (cb) and.push({ coreBusiness: { has: cb } });
  if (age) and.push({ ageRange: age });
  if (source) and.push({ source });
  if (color) and.push({ colorType: color });
  if (owner) and.push({ ownerId: owner === "none" ? null : owner });

  if (sp.due === "overdue") and.push({ tasks: { some: { ...open, dueDate: { lt: today.start } } } });
  if (sp.due === "today") and.push({ tasks: { some: { ...open, dueDate: { gte: today.start, lte: today.end } } } });
  if (sp.due === "none") and.push({ tasks: { none: open } });
  if (sp.due === "blocked") and.push({ blockedUntil: { gt: new Date() } });

  // Status seit mehr als X Tagen (z. B. "seit 3 Monaten verloren")
  const since = daysAgo(sp.since);
  if (since) and.push({ statusChangedAt: { lt: since } });
  // Letzter Kontakt: nie / vor mehr als X Tagen
  if (sp.contact === "never") and.push({ lastContactAt: null });
  else {
    const c = daysAgo(sp.contact);
    if (c) and.push({ OR: [{ lastContactAt: null }, { lastContactAt: { lt: c } }] });
  }

  if (q) {
    and.push({
      OR: [
        { company: { contains: q, mode: "insensitive" } },
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { contact2FirstName: { contains: q, mode: "insensitive" } },
        { contact2LastName: { contains: q, mode: "insensitive" } },
        { contact2Email: { contains: q, mode: "insensitive" } },
        { contact2Phone: { contains: q } },
        { city: { contains: q, mode: "insensitive" } },
        { zip: { startsWith: q } },
        { sourceDetail: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  return { AND: and };
}

/**
 * Leads, die der Admin verteilen kann: Filter + nie Blacklist, nie aktuell gesperrt,
 * standardmäßig ohne Leads, die schon in einer offenen Liste stecken.
 */
export function distributableWhere(sp: SP, today: { start: Date; end: Date }): Prisma.LeadWhereInput {
  return {
    AND: [
      leadWhere(sp, today),
      { status: { not: "BLACKLIST" } },
      { OR: [{ blockedUntil: null }, { blockedUntil: { lte: new Date() } }] },
      ...(sp.inlist === "1" ? [] : [{ tasks: { none: { done: false, listId: { not: null } } } }]),
    ],
  };
}

export const DISTRIBUTE_ORDER: Prisma.LeadOrderByWithRelationInput[] = [
  { lastContactAt: { sort: "asc", nulls: "first" } },
  { createdAt: "asc" },
];
