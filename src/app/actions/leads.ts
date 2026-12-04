"use server";

import type { ContactOutcome, LeadStatus } from "@prisma/client";
import { ActivityType, LeadStatus as LeadStatusEnum, ContactOutcome as OutcomeEnum } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findDuplicates, type DuplicateMatch } from "@/lib/duplicates";
import { endOfTodayBerlin } from "@/lib/format";
import { BLOCK_OPTIONS, OUTCOMES_NEED_DATE, STATUS_LABELS } from "@/lib/labels";
import { leadFromFormData, withNormalized } from "@/lib/lead-input";

export type LeadFormState =
  | { error?: string; fieldErrors?: Record<string, string>; duplicates?: DuplicateMatch[] }
  | undefined;

function zodErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] = i.message;
  return { error: "Bitte die markierten Felder prüfen", fieldErrors };
}

export async function createLead(_: LeadFormState, fd: FormData): Promise<LeadFormState> {
  const user = await requireUser();
  const parsed = leadFromFormData(fd);
  if (!parsed.success) return zodErrors(parsed.error.issues);

  // Duplikat-Prüfung – kann bewusst übersprungen werden ("Trotzdem anlegen"), außer bei Blacklist
  const duplicates = await findDuplicates(parsed.data);
  if (duplicates.some((d) => d.status === "BLACKLIST")) return { duplicates };
  if (fd.get("ignoreDuplicates") !== "1" && duplicates.length > 0) return { duplicates };

  const lead = await prisma.lead.create({
    data: { ...withNormalized(parsed.data), ownerId: parsed.data.ownerId ?? user.id },
  });
  revalidatePath("/leads");
  redirect(`/leads/${lead.id}`);
}

export async function updateLead(id: string, _: LeadFormState, fd: FormData): Promise<LeadFormState> {
  const user = await requireUser();
  const parsed = leadFromFormData(fd);
  if (!parsed.success) return zodErrors(parsed.error.issues);

  if (fd.get("ignoreDuplicates") !== "1") {
    const duplicates = await findDuplicates(parsed.data, id);
    if (duplicates.length > 0) return { duplicates };
  }

  const before = await prisma.lead.findUniqueOrThrow({ where: { id } });
  const data = withNormalized(parsed.data);
  await prisma.$transaction([
    prisma.lead.update({
      where: { id },
      data: { ...data, ...(data.status && data.status !== before.status && { statusChangedAt: new Date() }) },
    }),
    ...(data.status && data.status !== before.status
      ? [statusActivity(id, user.id, before.status, data.status), ...blacklistCleanup(id, data.status)]
      : []),
  ]);
  revalidatePath(`/leads/${id}`);
  redirect(`/leads/${id}`);
}

export async function deleteLead(fd: FormData) {
  await requireUser();
  await prisma.lead.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/leads");
  redirect("/leads");
}

/** Protokolliert einen Statuswechsel (erscheint unauffällig grau im Verlauf). */
function statusActivity(leadId: string, userId: string, from: LeadStatus, to: LeadStatus, at = new Date()) {
  return prisma.activity.create({
    data: { leadId, userId, type: ActivityType.STATUS, note: `${STATUS_LABELS[from]} → ${STATUS_LABELS[to]}`, createdAt: at },
  });
}

/** Blacklist: offene Wiedervorlagen entfernen – der Lead darf nicht mehr kontaktiert werden. */
function blacklistCleanup(leadId: string, status: LeadStatus | null) {
  return status === "BLACKLIST" ? [prisma.task.deleteMany({ where: { leadId, done: false } })] : [];
}

const BLOCK_TASK_PREFIX = "Sperre abgelaufen";

function blockOps(leadId: string, userId: string, assigneeId: string, leadName: string, days: number) {
  const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  until.setUTCHours(8, 0, 0, 0); // 09:00 bzw. 10:00 deutscher Zeit
  return [
    prisma.lead.update({ where: { id: leadId }, data: { blockedUntil: until } }),
    prisma.task.deleteMany({ where: { leadId, done: false, title: { startsWith: BLOCK_TASK_PREFIX } } }),
    // Taucht nach Ablauf automatisch als Wiedervorlage auf
    prisma.task.create({
      data: { title: `${BLOCK_TASK_PREFIX}: ${leadName}`, dueDate: until, leadId, assigneeId, createdById: userId },
    }),
  ];
}

function nameOf(l: { company: string | null; firstName: string | null; lastName: string | null }) {
  return l.company || [l.firstName, l.lastName].filter(Boolean).join(" ") || "Lead";
}

export async function blockLead(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get("id"));
  const days = Number(fd.get("days"));
  if (!BLOCK_OPTIONS.some((o) => o.days === days)) return;
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id } });
  await prisma.$transaction(blockOps(id, user.id, lead.ownerId ?? user.id, nameOf(lead), days));
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
}

export async function unblockLead(fd: FormData) {
  await requireUser();
  const id = String(fd.get("id"));
  await prisma.$transaction([
    prisma.lead.update({ where: { id }, data: { blockedUntil: null } }),
    prisma.task.deleteMany({ where: { leadId: id, done: false, title: { startsWith: BLOCK_TASK_PREFIX } } }),
  ]);
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
}

export type ActivityFormState =
  | { error?: string; ok?: number; completed?: number; nextLeadId?: string | null }
  | undefined;

/** Parst "YYYY-MM-DD" bzw. "YYYY-MM-DDTHH:mm" bzw. ISO. */
function parseDate(v: FormDataEntryValue | null) {
  const s = v ? String(v) : "";
  if (!s) return null;
  const d = new Date(s.length === 10 ? `${s}T09:00` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Speichert alles, was auf der Lead-Seite erfasst wurde, in einem Rutsch:
 * Ergebnis/Notiz, gewählte Phase, Wiedervorlage und das Erledigen offener Aufgaben.
 */
export async function addActivity(leadId: string, _: ActivityFormState, fd: FormData): Promise<ActivityFormState> {
  const user = await requireUser();

  const rawOutcome = String(fd.get("outcome") ?? "");
  const outcome = Object.values(OutcomeEnum).includes(rawOutcome as ContactOutcome) ? (rawOutcome as ContactOutcome) : null;
  // Kein Ergebnis = reine Notiz; "E-Mail geschickt" = E-Mail; sonst Kontakt
  const type: ActivityType = !outcome ? "NOTIZ" : outcome === "EMAIL_GESENDET" ? "EMAIL" : "KONTAKTIERT";
  const note = String(fd.get("note") ?? "").trim() || null;
  const rawStatus = String(fd.get("newStatus") ?? "");
  const chosenStatus = Object.values(LeadStatusEnum).includes(rawStatus as LeadStatus) ? (rawStatus as LeadStatus) : null;

  if (!outcome && !note && !chosenStatus) return { error: "Bitte ein Ergebnis wählen, eine Notiz eingeben oder eine Phase anklicken" };

  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
  if (lead.status === "BLACKLIST" && outcome && !chosenStatus) return { error: "Blacklist-Lead: nur Notizen möglich" };
  const leadName = nameOf(lead);

  // Phase: explizit angeklickt schlägt Automatik
  let newStatus: LeadStatus | null = chosenStatus;
  if (!newStatus) {
    if (outcome === "BLACKLIST") newStatus = "BLACKLIST";
    else if (outcome === "TERMIN_CLOSING") newStatus = "CLOSING";
    else if (outcome === "TERMIN_SETTING" && ["NEU", "OPENING", "VERLOREN", "UNQUALIFIZIERT"].includes(lead.status))
      newStatus = "SETTING";
    else if (outcome === "KEIN_INTERESSE" && fd.get("markLost") === "on") newStatus = "VERLOREN";
    else if (lead.status === "NEU" && outcome) newStatus = "OPENING"; // erster Kontakt
  }
  if (newStatus === lead.status) newStatus = null;

  // Wiedervorlage (nicht bei Blacklist); bei Rückruf/Termin Pflicht
  const toBlacklist = newStatus === "BLACKLIST";
  const followUpDate = toBlacklist ? null : parseDate(fd.get("followUpDate"));
  if (!toBlacklist && outcome && OUTCOMES_NEED_DATE.includes(outcome) && !followUpDate)
    return { error: outcome === "RUECKRUF" ? "Bitte angeben, wann der Rückruf ist" : "Bitte das Datum des Termins angeben" };
  const rawAssignee = String(fd.get("followUpAssignee") ?? "");
  const assigneeId =
    (rawAssignee && (await prisma.user.findUnique({ where: { id: rawAssignee }, select: { id: true } }))?.id) ||
    lead.ownerId ||
    user.id;
  const followUpTitle =
    outcome === "RUECKRUF"
      ? `Rückruf: ${leadName}`
      : outcome === "TERMIN_SETTING"
        ? `Erstgespräch (QC): ${leadName}`
        : outcome === "TERMIN_CLOSING"
          ? `Zweitgespräch (SC): ${leadName}`
          : `Wiedervorlage: ${leadName}`;

  // Offene Aufgaben dieses Leads, die mit dem Speichern erledigt werden
  const completeIds = fd.getAll("completeTask").map(String).filter(Boolean);
  const now = new Date();

  await prisma.$transaction([
    ...(outcome || note ? [prisma.activity.create({ data: { leadId, userId: user.id, type, outcome, note, createdAt: now } })] : []),
    prisma.lead.update({
      where: { id: leadId },
      data: {
        updatedAt: now,
        ...(outcome && { lastContactAt: now }),
        ...(newStatus && { status: newStatus, statusChangedAt: now }),
        ...(toBlacklist && { blockedUntil: null }),
      },
    }),
    // Statuszeile direkt über dem Eintrag
    ...(newStatus ? [statusActivity(leadId, user.id, lead.status, newStatus, new Date(now.getTime() + 1))] : []),
    ...(completeIds.length && !toBlacklist
      ? [prisma.task.updateMany({ where: { id: { in: completeIds }, leadId, done: false }, data: { done: true, completedAt: now } })]
      : []),
    ...(newStatus ? blacklistCleanup(leadId, newStatus) : []),
    ...(followUpDate
      ? [prisma.task.create({ data: { title: followUpTitle, dueDate: followUpDate, leadId, assigneeId, createdById: user.id } })]
      : []),
  ]);

  // Nächster Lead aus der eigenen Aufgabenliste (fällig bis heute Abend)
  let nextLeadId: string | null = null;
  if (completeIds.length) {
    const next = await prisma.task.findFirst({
      where: { assigneeId: user.id, done: false, leadId: { not: leadId }, dueDate: { lte: endOfTodayBerlin() } },
      orderBy: { dueDate: "asc" },
      select: { leadId: true },
    });
    nextLeadId = next?.leadId ?? null;
  }

  revalidatePath("/", "layout");
  return { ok: Date.now(), completed: completeIds.length, nextLeadId };
}

export async function deleteActivity(fd: FormData) {
  await requireUser();
  const a = await prisma.activity.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath(`/leads/${a.leadId}`);
}
