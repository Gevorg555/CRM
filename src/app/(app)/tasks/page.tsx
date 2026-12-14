import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { TaskForm } from "@/components/task-form";
import { TaskList } from "@/components/task-list";
import { Card, PageHeader, btn, cx } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endOfTodayBerlin, startOfTodayBerlin } from "@/lib/format";

export const dynamic = "force-dynamic";

const include = {
  assignee: { select: { name: true } },
  lead: { select: { id: true, company: true, firstName: true, lastName: true, phone: true, status: true, blockedUntil: true } },
} satisfies Prisma.TaskInclude;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const user = await requireUser();
  const { who } = await searchParams;
  const users = await prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  // Wessen Aufgaben: meine (Standard), eine bestimmte Person oder das ganze Team
  const all = who === "all";
  const person = all ? null : (users.find((u) => u.id === who && u.id !== user.id) ?? null);
  const shownId = all ? null : (person?.id ?? user.id);
  const base: Prisma.TaskWhereInput = shownId ? { assigneeId: shownId } : {};
  const start = startOfTodayBerlin();
  const end = endOfTodayBerlin();
  const firstName = (name: string) => name.split(" ")[0] || name;
  const tabs = [
    { v: "", label: "Meine" },
    ...users.filter((u) => u.id !== user.id).map((u) => ({ v: u.id, label: firstName(u.name) })),
    { v: "all", label: "Ganzes Team" },
  ];
  const activeTab = all ? "all" : (person?.id ?? "");

  const [overdue, today, upcoming, done, firstDue] = await Promise.all([
    prisma.task.findMany({ where: { ...base, done: false, dueDate: { lt: start } }, orderBy: { dueDate: "asc" }, include }),
    prisma.task.findMany({ where: { ...base, done: false, dueDate: { gte: start, lte: end } }, orderBy: { dueDate: "asc" }, include }),
    prisma.task.findMany({ where: { ...base, done: false, dueDate: { gt: end } }, orderBy: { dueDate: "asc" }, include, take: 200 }),
    prisma.task.findMany({ where: { ...base, done: true }, orderBy: { completedAt: "desc" }, include, take: 20 }),
    // Einstieg zum Abarbeiten: älteste fällige eigene Aufgabe mit Lead
    prisma.task.findFirst({
      where: { assigneeId: user.id, done: false, dueDate: { lte: end }, leadId: { not: null } },
      orderBy: { dueDate: "asc" },
      select: { leadId: true },
    }),
  ]);

  const section = (title: string, tasks: typeof overdue, tone?: string) => (
    <Card title={<span className={tone}>{`${title} (${tasks.length})`}</span>}>
      {tasks.length ? <TaskList tasks={tasks} showLead showAssignee={all} /> : <p className="text-sm text-zinc-400">Keine.</p>}
    </Card>
  );

  return (
    <>
      <PageHeader
        title={person ? `Aufgaben von ${firstName(person.name)}` : "Aufgaben"}
        subtitle={
          <>
            Verteilte Leads und Wiedervorlagen ·{" "}
            <Link href={shownId ? `/auswertung?u=${shownId}` : "/auswertung"} className="text-indigo-600 hover:underline">
              {person ? `Performance von ${firstName(person.name)}` : all ? "Performance des Teams" : "Meine Performance"} →
            </Link>
          </>
        }
        actions={
          <div className="flex items-center gap-2">
          {firstDue?.leadId && (
            <Link href={`/leads/${firstDue.leadId}`} className={btn.primary}>
              ▶ Abarbeiten
            </Link>
          )}
          <div className="flex rounded-md border border-zinc-300 bg-white p-0.5 text-sm">
            {tabs.map(({ v, label }) => (
              <Link
                key={v}
                href={v ? `/tasks?who=${v}` : "/tasks"}
                className={cx("rounded px-3 py-1.5", activeTab === v ? "bg-indigo-600 text-white" : "text-zinc-600")}
              >
                {label}
              </Link>
            ))}
          </div>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {section("Überfällig", overdue, "text-red-600")}
          {section("Heute", today, "text-amber-600")}
          {section("Demnächst", upcoming)}
          {section("Zuletzt erledigt", done, "text-zinc-500")}
        </div>
        <Card title="Neue Aufgabe (ohne Lead)">
          <TaskForm users={users} defaultAssignee={user.id} />
          <p className="mt-3 text-xs text-zinc-500">
            Tipp: Wiedervorlagen zu einem Lead legst du am besten direkt auf der Lead-Seite an.
          </p>
        </Card>
      </div>
    </>
  );
}
