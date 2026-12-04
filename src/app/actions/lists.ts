"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endOfTodayBerlin, startOfTodayBerlin } from "@/lib/format";
import { DISTRIBUTE_ORDER, FILTER_KEYS, distributableWhere } from "@/lib/lead-filter";

export type DistributeState = { error?: string; ok?: number; message?: string } | undefined;

const MAX_LEADS = 2000;

/** Verteilt die gefilterten Leads gleichmäßig (reihum) als Aufgaben an die gewählten Personen. */
export async function distributeLeads(_: DistributeState, fd: FormData): Promise<DistributeState> {
  const admin = await requireAdmin();
  const sp: Record<string, string> = {};
  for (const k of [...FILTER_KEYS, "inlist"]) {
    const v = fd.get(k);
    if (v) sp[k] = String(v);
  }
  const name = String(fd.get("name") ?? "").trim();
  const due = String(fd.get("due") ?? "");
  const limit = Number(fd.get("limit")) || MAX_LEADS;
  const userIds = fd.getAll("users").map(String).filter(Boolean);
  const transferOwner = fd.get("transferOwner") === "on";

  if (!name) return { error: "Bitte der Liste einen Namen geben (z. B. „Reaktivierung Verlorene Q3“)" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Bitte ein Fälligkeitsdatum wählen" };
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true }, orderBy: { name: "asc" } });
  if (users.length === 0) return { error: "Bitte mindestens eine Person auswählen" };

  const leads = await prisma.lead.findMany({
    where: distributableWhere(sp, { start: startOfTodayBerlin(), end: endOfTodayBerlin() }),
    orderBy: DISTRIBUTE_ORDER,
    take: Math.min(Math.max(1, limit), MAX_LEADS),
    select: { id: true },
  });
  if (leads.length === 0) return { error: "Mit diesen Filtern gibt es keine Leads zum Verteilen" };

  const dueDate = new Date(`${due}T08:00:00.000Z`); // 09:00 bzw. 10:00 deutscher Zeit
  // Reihum verteilen → jede Person bekommt eine ähnliche Mischung
  const byUser = new Map<string, string[]>(users.map((u) => [u.id, []]));
  leads.forEach((l, i) => byUser.get(users[i % users.length].id)!.push(l.id));

  await prisma.$transaction(async (tx) => {
    const list = await tx.callList.create({ data: { name, createdById: admin.id } });
    await tx.task.createMany({
      data: [...byUser].flatMap(([assigneeId, ids]) =>
        ids.map((leadId) => ({ title: name, dueDate, leadId, assigneeId, createdById: admin.id, listId: list.id })),
      ),
    });
    if (transferOwner) {
      for (const [ownerId, ids] of byUser) {
        if (ids.length) await tx.lead.updateMany({ where: { id: { in: ids } }, data: { ownerId } });
      }
    }
  }, { timeout: 30000 });

  revalidatePath("/", "layout");
  return {
    ok: Date.now(),
    message: `${leads.length} ${leads.length === 1 ? "Lead" : "Leads"} auf ${users.length} ${users.length === 1 ? "Person" : "Personen"} verteilt.`,
  };
}

/** Löscht eine Liste samt ihren Aufgaben (Einträge im Verlauf der Leads bleiben erhalten). */
export async function deleteList(fd: FormData) {
  await requireAdmin();
  await prisma.callList.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/", "layout");
}
