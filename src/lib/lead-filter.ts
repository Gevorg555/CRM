import type { Prisma } from "@prisma/client";
import { AgeRange, ColorType, CoreBusiness, LeadSource, LeadStatus } from "@prisma/client";
import { ACTIVE_STAGES } from "./labels";

type SP = Record<string, string | undefined | null>;

function pick<T extends string>(v: string | undefined | null, allowed: Record<string, T>) {
  return v && (Object.values(allowed) as string[]).includes(v) ? (v as T) : undefined;
}

/** Gemeinsame Filterlogik für Lead-Liste und CSV-Export. */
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

  if (q) {
    and.push({
      OR: [
        { company: { contains: q, mode: "insensitive" } },
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { city: { contains: q, mode: "insensitive" } },
        { zip: { startsWith: q } },
        { sourceDetail: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  return { AND: and };
}
