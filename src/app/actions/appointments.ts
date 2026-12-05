"use server";

import { randomUUID } from "node:crypto";
import type { AppointmentNext, AppointmentResult, LeadStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtDateTime, leadName } from "@/lib/format";
import { APPOINTMENT_LABELS, NEXT_LABELS, NEXT_OPTIONS, RESULT_LABELS, STATUS_LABELS } from "@/lib/labels";

export type AppointmentFormState = { error?: string; ok?: number } | undefined;

const RESULTS: AppointmentResult[] = ["GEFUEHRT", "NO_SHOW", "ABGESAGT"];

function parseDate(v: FormDataEntryValue | null) {
  const s = v ? String(v) : "";
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Ergebnis eines QC/SC-Termins: geführt / No-Show / abgesagt und – wenn geführt – der nächste Schritt.
 * Setzt passend den Lead-Status, erledigt die Termin-Aufgabe und legt Folgetermin bzw. Wiedervorlage an.
 */
export async function saveAppointmentResult(id: string, _: AppointmentFormState, fd: FormData): Promise<AppointmentFormState> {
  const user = await requireUser();
  const appt = await prisma.appointment.findUniqueOrThrow({ where: { id }, include: { lead: true } });
  if (appt.result) return { error: "Für diesen Termin ist schon ein Ergebnis eingetragen" };

  const result = String(fd.get("result") ?? "") as AppointmentResult;
  if (!RESULTS.includes(result)) return { error: "Bitte wählen: geführt, No-Show oder abgesagt" };
  const rawNext = String(fd.get("next") ?? "") as AppointmentNext;
  const next = result === "GEFUEHRT" && NEXT_OPTIONS[appt.type].includes(rawNext) ? rawNext : null;
  if (result === "GEFUEHRT" && !next) return { error: "Bitte den nächsten Schritt wählen" };

  const date = parseDate(fd.get("date"));
  if ((next === "SC_VEREINBART" || next === "FOLLOW_UP") && !date)
    return { error: next === "SC_VEREINBART" ? "Bitte das Datum des SC angeben" : "Bitte angeben, wann das Follow-Up ist" };
  const note = String(fd.get("note") ?? "").trim();

  const lead = appt.lead;
  const name = leadName(lead);
  const now = new Date();
  const assigneeId = lead.ownerId ?? user.id;

  // Neuer Lead-Status
  let newStatus: LeadStatus | null =
    next === "UNQUALIFIZIERT"
      ? "UNQUALIFIZIERT"
      : next === "SC_VEREINBART"
        ? "CLOSING"
        : next === "CLOSING"
          ? "ABGESCHLOSSEN"
          : next === "VERLOREN"
            ? "VERLOREN"
            : null;
  if (newStatus === lead.status) newStatus = null;

  // Folge-Aufgabe: SC-Termin, Follow-Up oder (bei No-Show/Abgesagt optional) "neuen Termin klären"
  const followTitle =
    next === "SC_VEREINBART"
      ? `${APPOINTMENT_LABELS.SC}: ${name}`
      : next === "FOLLOW_UP"
        ? `${appt.type} Follow-Up: ${name}`
        : `Neuen ${appt.type}-Termin klären: ${name}`;
  const followDate = next === "SC_VEREINBART" || next === "FOLLOW_UP" || result !== "GEFUEHRT" ? date : null;
  const taskId = randomUUID();

  const summary = `${appt.type} ${RESULT_LABELS[result].toLowerCase()}${next ? ` → ${NEXT_LABELS[next]}` : ""}`;
  const detail = [`${APPOINTMENT_LABELS[appt.type]} vom ${fmtDateTime(appt.scheduledAt)}`, note].filter(Boolean).join("\n");

  await prisma.$transaction([
    prisma.appointment.update({ where: { id }, data: { result, next, resultAt: now } }),
    ...(appt.taskId ? [prisma.task.updateMany({ where: { id: appt.taskId, done: false }, data: { done: true, completedAt: now } })] : []),
    prisma.activity.create({ data: { leadId: lead.id, userId: user.id, type: "MEETING", note: `${summary}\n${detail}`, createdAt: now } }),
    prisma.lead.update({
      where: { id: lead.id },
      data: {
        updatedAt: now,
        ...(result === "GEFUEHRT" && { lastContactAt: now }),
        ...(newStatus && { status: newStatus, statusChangedAt: now }),
      },
    }),
    ...(newStatus
      ? [
          prisma.activity.create({
            data: {
              leadId: lead.id,
              userId: user.id,
              type: "STATUS",
              note: `${STATUS_LABELS[lead.status]} → ${STATUS_LABELS[newStatus]}`,
              createdAt: new Date(now.getTime() + 1),
            },
          }),
        ]
      : []),
    ...(followDate
      ? [prisma.task.create({ data: { id: taskId, title: followTitle, dueDate: followDate, leadId: lead.id, assigneeId, createdById: user.id } })]
      : []),
    ...(followDate && next === "SC_VEREINBART"
      ? [prisma.appointment.create({ data: { leadId: lead.id, type: "SC", scheduledAt: followDate, bookedById: user.id, taskId, createdAt: now } })]
      : []),
  ]);

  revalidatePath("/", "layout");
  return { ok: Date.now() };
}
