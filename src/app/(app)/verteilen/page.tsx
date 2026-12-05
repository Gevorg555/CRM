import type { LeadStatus } from "@prisma/client";
import Link from "next/link";
import { deleteList } from "@/app/actions/lists";
import { DistributeForm } from "@/components/distribute-form";
import { ConfirmSubmit } from "@/components/submit-button";
import { Card, PageHeader, StatusBadge, btn, cx, inputCls } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endOfTodayBerlin, fmtDate, leadName, startOfTodayBerlin } from "@/lib/format";
import {
  AGE_FILTER_OPTIONS,
  CORE_BUSINESS_LABELS,
  EXIT_STAGES,
  PIPELINE_STAGES,
  SOURCE_LABELS,
  STATUS_LABELS,
  entries,
} from "@/lib/labels";
import { DISTRIBUTE_ORDER, FILTER_KEYS, distributableWhere } from "@/lib/lead-filter";

export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;
const PREVIEW_MAX = 500;
const PREVIEW_FIRST = 8;

export default async function DistributePage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = { start: startOfTodayBerlin(), end: endOfTodayBerlin() };
  const where = distributableWhere(sp, today);

  const [count, sample, users, lists] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: DISTRIBUTE_ORDER,
      take: PREVIEW_MAX,
      select: { id: true, company: true, firstName: true, lastName: true, city: true, status: true, lastContactAt: true },
    }),
    prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.callList.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { createdBy: { select: { name: true } } } }),
  ]);
  const progress = lists.length
    ? await prisma.task.groupBy({
        by: ["listId", "assigneeId", "done"],
        where: { listId: { in: lists.map((l) => l.id) } },
        _count: true,
      })
    : [];
  const userName = new Map(users.map((u) => [u.id, u.name]));

  const filters: Record<string, string> = {};
  for (const k of [...FILTER_KEYS, "inlist"]) if (sp[k]) filters[k] = sp[k]!;
  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());

  return (
    <>
      <PageHeader title="Leads verteilen" subtitle="Leads filtern und dem Team als Aufgaben zuteilen" />

      <div className="space-y-6">
        <Card title="1. Leads auswählen">
          <form action="/verteilen" className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <select name="status" defaultValue={sp.status ?? ""} className={inputCls}>
              <option value="">Status: alle</option>
              <option value="ACTIVE">Aktive Pipeline</option>
              <optgroup label="Pipeline">
                {PIPELINE_STAGES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </optgroup>
              <optgroup label="Ausgang">
                {EXIT_STAGES.filter((s) => s !== "BLACKLIST").map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </optgroup>
            </select>
            <select name="since" defaultValue={sp.since ?? ""} className={inputCls}>
              <option value="">Status seit: egal</option>
              {AGE_FILTER_OPTIONS.map((o) => <option key={o.days} value={o.days}>seit mehr als {o.label}</option>)}
            </select>
            <select name="contact" defaultValue={sp.contact ?? ""} className={inputCls}>
              <option value="">Letzter Kontakt: egal</option>
              <option value="never">noch nie kontaktiert</option>
              {AGE_FILTER_OPTIONS.map((o) => <option key={o.days} value={o.days}>vor mehr als {o.label} / nie</option>)}
            </select>
            <select name="owner" defaultValue={sp.owner ?? ""} className={inputCls}>
              <option value="">Zuständig: alle</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              <option value="none">— niemand —</option>
            </select>
            <select name="cb" defaultValue={sp.cb ?? ""} className={inputCls}>
              <option value="">Kerngeschäft: alle</option>
              {entries(CORE_BUSINESS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select name="source" defaultValue={sp.source ?? ""} className={inputCls}>
              <option value="">Quelle: alle</option>
              {entries(SOURCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input name="q" defaultValue={sp.q} placeholder="Ort, PLZ, Firma …" className={inputCls} />
            <button className={btn.secondary}>Anwenden</button>
            <label className="col-span-2 flex items-center gap-2 text-xs text-zinc-600 md:col-span-4">
              <input type="checkbox" name="inlist" value="1" defaultChecked={sp.inlist === "1"} className="accent-indigo-600" />
              auch Leads einbeziehen, die schon in einer offenen Liste sind
            </label>
          </form>

          <div className="mt-4 mb-2 flex flex-wrap items-baseline gap-x-3 border-t border-zinc-100 pt-4">
            <span className="text-3xl font-semibold">{count}</span>
            <span className="text-sm text-zinc-600">Leads passen</span>
            <span className="text-xs text-zinc-400">
              Blacklist und gesperrte Leads sind immer ausgeschlossen. Reihenfolge: am längsten ohne Kontakt zuerst.
            </span>
          </div>
          {sample.length > 0 && (
            <>
              <LeadRows leads={sample.slice(0, PREVIEW_FIRST)} />
              {sample.length > PREVIEW_FIRST && (
                <details className="group">
                  <summary className="cursor-pointer list-none py-1.5 text-xs font-medium text-indigo-600 hover:underline">
                    <span className="group-open:hidden">… und {count - PREVIEW_FIRST} weitere anzeigen</span>
                    <span className="hidden group-open:inline">weniger anzeigen</span>
                  </summary>
                  <LeadRows leads={sample.slice(PREVIEW_FIRST)} />
                  {count > sample.length && (
                    <p className="py-1.5 text-xs text-zinc-400">
                      Angezeigt werden die ersten {sample.length}. Verteilt werden alle {count}.
                    </p>
                  )}
                </details>
              )}
            </>
          )}
        </Card>

        <Card title="2. Verteilen">
          <DistributeForm key={JSON.stringify(filters)} users={users} count={count} filters={filters} today={todayStr} />
        </Card>

        <Card title="Listen & Fortschritt">
          {lists.length === 0 ? (
            <p className="text-sm text-zinc-500">Noch keine Listen verteilt.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {lists.map((list) => {
                const rows = progress.filter((p) => p.listId === list.id);
                const total = rows.reduce((n, r) => n + r._count, 0);
                const done = rows.filter((r) => r.done).reduce((n, r) => n + r._count, 0);
                const people = [...new Set(rows.map((r) => r.assigneeId))].map((id) => {
                  const mine = rows.filter((r) => r.assigneeId === id);
                  return {
                    name: (id && userName.get(id)) ?? "—",
                    total: mine.reduce((n, r) => n + r._count, 0),
                    done: mine.filter((r) => r.done).reduce((n, r) => n + r._count, 0),
                  };
                });
                const pct = total ? Math.round((done / total) * 100) : 0;
                return (
                  <li key={list.id} className="py-3">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <span className="font-medium">{list.name}</span>
                      <span className="text-xs text-zinc-400">
                        {fmtDate(list.createdAt)} · {list.createdBy?.name ?? "—"}
                      </span>
                      <span className="ml-auto text-sm">
                        <b>{done}</b> von {total} erledigt ({pct} %)
                      </span>
                      <form action={deleteList}>
                        <input type="hidden" name="id" value={list.id} />
                        <ConfirmSubmit
                          message={`Liste „${list.name}“ löschen? Die offenen Aufgaben daraus verschwinden. Einträge im Verlauf der Leads bleiben.`}
                          className="text-xs text-zinc-400 hover:text-red-600"
                        >
                          löschen
                        </ConfirmSubmit>
                      </form>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                      <div className={cx("h-full", pct === 100 ? "bg-emerald-500" : "bg-indigo-500")} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 text-xs text-zinc-500">
                      {people.map((p) => (
                        <span key={p.name}>
                          {p.name}: {p.done}/{p.total}
                        </span>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

type PreviewLead = {
  id: string;
  company: string | null;
  firstName: string | null;
  lastName: string | null;
  city: string | null;
  status: LeadStatus;
  lastContactAt: Date | null;
};

function LeadRows({ leads }: { leads: PreviewLead[] }) {
  return (
    <ul className="divide-y divide-zinc-100 text-sm">
      {leads.map((l) => (
        <li key={l.id} className="flex items-center gap-3 py-1.5">
          <Link href={`/leads/${l.id}`} className="min-w-0 flex-1 truncate text-indigo-700 hover:underline">{leadName(l)}</Link>
          <span className="text-xs text-zinc-500">{l.city}</span>
          <StatusBadge status={l.status} />
          <span className="w-28 text-right text-xs text-zinc-400">
            {l.lastContactAt ? `Kontakt ${fmtDate(l.lastContactAt)}` : "nie kontaktiert"}
          </span>
        </li>
      ))}
    </ul>
  );
}
