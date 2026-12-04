"use server";

import type { ContactOutcome, LeadStatus } from "@prisma/client";
import { ActivityType, LeadStatus as LeadStatusEnum, ContactOutcome as OutcomeEnum } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findDuplicates, type DuplicateMatch } from "@/lib/duplicates";
import { fmtDate } from "@/lib/format";
import { BLOCK_OPTIONS, STATUS_LABELS } from "@/lib/labels";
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
    prisma.lead.update({ where: { id }, data }),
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

function statusActivity(leadId: string, userId: string, from: LeadStatus, to: LeadStatus) {
  return prisma.activity.create({
    data: {
      leadId,
      userId,
      type: ActivityType.STATUS,
      note: `${STATUS_LABELS[from]} → ${STATUS_LABELS[to]}`,
    },
  });
}

export async function setStatus(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get("id"));
  const status = String(fd.get("status")) as LeadStatus;
  if (!Object.values(LeadStatusEnum).includes(status)) return;
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id } });
  if (lead.status === status) return;
  await prisma.$transaction([
    prisma.lead.update({ where: { id }, data: { status, ...(status === "BLACKLIST" && { blockedUntil: null }) } }),
    statusActivity(id, user.id, lead.status, status),
    ...blacklistCleanup(id, status),
  ]);
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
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
    prisma.activity.create({
      data: { leadId, userId, type: ActivityType.STATUS, note: `🔒 Gesperrt bis ${fmtDate(until)}` },
    }),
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
  const user = await requireUser();
  const id = String(fd.get("id"));
  await prisma.$transaction([
    prisma.lead.update({ where: { id }, data: { blockedUntil: null } }),
    prisma.activity.create({ data: { leadId: id, userId: user.id, type: ActivityType.STATUS, note: "🔓 Sperre aufgehoben" } }),
    prisma.task.deleteMany({ where: { leadId: id, done: false, title: { startsWith: BLOCK_TASK_PREFIX } } }),
  ]);
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
}

export type ActivityFormState = { error?: string; ok?: number } | undefined;

/** Parst "YYYY-MM-DD" bzw. "YYYY-MM-DDTHH:mm" als lokale Zeit. */
function parseDate(v: FormDataEntryValue | null) {
  const s = v ? String(v) : "";
  if (!s) return null;
  const d = new Date(s.length === 10 ? `${s}T09:00` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function addActivity(leadId: string, _: ActivityFormState, fd: FormData): Promise<ActivityFormState> {
  const user = await requireUser();
  const type = String(fd.get("type")) as ActivityType;
  if (!["KONTAKTIERT", "EMAIL", "MEETING", "NOTIZ"].includes(type)) return { error: "Bitte einen Typ wählen" };

  const rawOutcome = String(fd.get("outcome") ?? "");
  const outcome =
    type === "KONTAKTIERT" && Object.values(OutcomeEnum).includes(rawOutcome as ContactOutcome)
      ? (rawOutcome as ContactOutcome)
      : null;

  const note = String(fd.get("note") ?? "").trim() || null;
  if (!outcome && !note) return { error: "Bitte ein Ergebnis wählen oder eine Notiz eingeben" };

  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
  const leadName = nameOf(lead);

  // Automatische Phasenwechsel
  let newStatus: LeadStatus | null = null;
  if (outcome === "BLACKLIST") newStatus = "BLACKLIST";
  else if (outcome === "TERMIN_CLOSING") newStatus = "CLOSING";
  else if (outcome === "TERMIN_SETTING" && ["NEU", "OPENING", "VERLOREN", "UNQUALIFIZIERT"].includes(lead.status))
    newStatus = "SETTING";
  else if (outcome === "KEIN_INTERESSE" && fd.get("markLost") === "on") newStatus = "VERLOREN";
  else if (lead.status === "NEU" && type !== "NOTIZ") newStatus = "OPENING"; // erster Kontakt
  if (newStatus === lead.status) newStatus = null;

  // Wiedervorlage aus der Aktivität heraus (nicht bei Blacklist)
  const followUpDate = outcome === "BLACKLIST" ? null : parseDate(fd.get("followUpDate"));
  const followUpTitle =
    String(fd.get("followUpTitle") ?? "").trim() ||
    (outcome === "RUECKRUF"
      ? `Rückruf: ${leadName}`
      : outcome === "TERMIN_CLOSING"
        ? `Closing-Termin: ${leadName}`
        : outcome === "TERMIN_SETTING"
          ? `Setting-Termin: ${leadName}`
          : `Wiedervorlage: ${leadName}`);

  // Optionale Sperre ("jetzt nicht, in X wieder")
  const blockDays = Number(fd.get("blockDays"));
  const doBlock = outcome !== "BLACKLIST" && BLOCK_OPTIONS.some((o) => o.days === blockDays);

  await prisma.$transaction([
    prisma.activity.create({ data: { leadId, userId: user.id, type, outcome, note } }),
    ...(newStatus
      ? [
          prisma.lead.update({
            where: { id: leadId },
            data: { status: newStatus, ...(newStatus === "BLACKLIST" && { blockedUntil: null }) },
          }),
          statusActivity(leadId, user.id, lead.status, newStatus),
          ...blacklistCleanup(leadId, newStatus),
        ]
      : [prisma.lead.update({ where: { id: leadId }, data: { updatedAt: new Date() } })]),
    ...(followUpDate
      ? [
          prisma.task.create({
            data: {
              title: followUpTitle,
              dueDate: followUpDate,
              leadId,
              assigneeId: lead.ownerId ?? user.id,
              createdById: user.id,
            },
          }),
        ]
      : []),
    ...(doBlock ? blockOps(leadId, user.id, lead.ownerId ?? user.id, leadName, blockDays) : []),
  ]);
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  return { ok: Date.now() };
}

export async function deleteActivity(fd: FormData) {
  await requireUser();
  const a = await prisma.activity.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath(`/leads/${a.leadId}`);
}
