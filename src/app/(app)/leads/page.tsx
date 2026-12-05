import type { Prisma } from "@prisma/client";
import type { LeadStatus } from "@prisma/client";
import Link from "next/link";
import { PhoneLink } from "@/components/contact-links";
import { ButtonLink, PageHeader, StatusBadge, btn, cx, inputCls, inputInline } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endOfTodayBerlin, fmtDate, fmtDue, personName, startOfTodayBerlin } from "@/lib/format";
import {
  ACTIVE_STAGES,
  AGE_FILTER_OPTIONS,
  AGE_LABELS,
  COLOR_DOTS,
  COLOR_LABELS,
  CORE_BUSINESS_LABELS,
  EXIT_STAGES,
  PIPELINE_STAGES,
  SOURCE_LABELS,
  STATUS_LABELS,
  entries,
} from "@/lib/labels";
import { FILTER_KEYS, leadWhere } from "@/lib/lead-filter";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;

type SP = Record<string, string | undefined>;

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireUser();
  const sp = await searchParams;
  const sort = sp.sort === "company" || sp.sort === "created" || sp.sort === "contact" ? sp.sort : "updated";
  const page = Math.max(1, Number(sp.page) || 1);
  const where = leadWhere(sp, { start: startOfTodayBerlin(), end: endOfTodayBerlin() });

  const orderBy: Prisma.LeadOrderByWithRelationInput =
    sort === "company"
      ? { company: "asc" }
      : sort === "created"
        ? { createdAt: "desc" }
        : sort === "contact"
          ? { lastContactAt: { sort: "asc", nulls: "first" } }
          : { updatedAt: "desc" };

  const [leads, total, users, counts] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        owner: { select: { name: true } },
        tasks: { where: { done: false }, orderBy: { dueDate: "asc" }, take: 1, select: { dueDate: true, title: true } },
      },
    }),
    prisma.lead.count({ where }),
    prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.lead.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: LeadStatus) => counts.find((c) => c.status === s)?._count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (patch: SP) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, v);
    return `/leads?${p.toString()}`;
  };
  const hasFilter = FILTER_KEYS.some((k) => sp[k]);
  const moreFilters = ["due", "since", "contact", "cb", "source", "age", "color"].filter((k) => sp[k]).length + (sp.sort ? 1 : 0);
  const start = startOfTodayBerlin();
  const end = endOfTodayBerlin();
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle={`${total} ${total === 1 ? "Lead" : "Leads"}${hasFilter ? " gefiltert" : ""}${!sp.status ? " · ohne Blacklist" : ""}`}
        actions={
          <>
            <a href={`/api/export?${new URLSearchParams(sp as Record<string, string>).toString()}`} className={btn.secondary}>
              CSV-Export
            </a>
            <ButtonLink href="/leads/new">+ Neuer Lead</ButtonLink>
          </>
        }
      />

      <form className="mb-4 space-y-2" action="/leads">
        <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <input name="q" defaultValue={sp.q} placeholder="Suche: Firma, Name, E-Mail, Telefon, Ort …" className={inputCls} />
          <select name="status" defaultValue={sp.status ?? ""} className={inputInline}>
            <option value="">Status: alle (ohne Blacklist)</option>
            <option value="ACTIVE">Aktive Pipeline ({ACTIVE_STAGES.reduce((n, s) => n + count(s), 0)})</option>
            <optgroup label="Pipeline">
              {PIPELINE_STAGES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]} ({count(s)})</option>)}
            </optgroup>
            <optgroup label="Ausgang">
              {EXIT_STAGES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]} ({count(s)})</option>)}
            </optgroup>
          </select>
          <select name="owner" defaultValue={sp.owner ?? ""} className={inputInline}>
            <option value="">Zuständig: alle</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            <option value="none">— niemand —</option>
          </select>
          <button className={btn.primary}>Filtern</button>
        </div>
        <details className="group" open={moreFilters > 0}>
          <summary className="cursor-pointer list-none text-xs text-zinc-500 hover:text-zinc-800">
            <span className="group-open:hidden">▸ Weitere Filter{moreFilters > 0 ? ` (${moreFilters} aktiv)` : ""}</span>
            <span className="hidden group-open:inline">▾ Weitere Filter</span>
            {hasFilter && (
              <Link href="/leads" className="ml-3 text-zinc-500 underline hover:text-zinc-800">zurücksetzen</Link>
            )}
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
            <select name="due" defaultValue={sp.due ?? ""} className={inputCls}>
              <option value="">Wiedervorlage: egal</option>
              <option value="overdue">überfällig</option>
              <option value="today">heute fällig</option>
              <option value="none">keine geplant</option>
              <option value="blocked">gesperrt</option>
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
            <select name="sort" defaultValue={sort} className={inputCls} title="Sortierung">
              <option value="updated">Sortierung: zuletzt bearbeitet</option>
              <option value="contact">Am längsten ohne Kontakt</option>
              <option value="created">Neueste zuerst</option>
              <option value="company">Firma A–Z</option>
            </select>
            <select name="cb" defaultValue={sp.cb ?? ""} className={inputCls}>
              <option value="">Kerngeschäft: alle</option>
              {entries(CORE_BUSINESS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select name="source" defaultValue={sp.source ?? ""} className={inputCls}>
              <option value="">Quelle: alle</option>
              {entries(SOURCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select name="age" defaultValue={sp.age ?? ""} className={inputCls}>
              <option value="">Alter: alle</option>
              {entries(AGE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select name="color" defaultValue={sp.color ?? ""} className={inputCls}>
              <option value="">Farbtyp: alle</option>
              {entries(COLOR_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </details>
      </form>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-2.5 font-medium">Firma</th>
              <th className="px-4 py-2.5 font-medium">Ansprechpartner</th>
              <th className="px-4 py-2.5 font-medium">Telefon</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Nächste Wiedervorlage</th>
              <th className="px-4 py-2.5 font-medium">Zuständig</th>
              <th className="px-4 py-2.5 font-medium">Letzter Kontakt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {leads.map((l) => {
              const next = l.tasks[0];
              const overdue = next && next.dueDate < start;
              const today = next && next.dueDate >= start && next.dueDate <= end;
              const blocked = l.blockedUntil && l.blockedUntil > now;
              return (
                <tr key={l.id} className={cx("hover:bg-zinc-50", l.status === "BLACKLIST" && "bg-red-50/40")}>
                  <td className="px-4 py-2.5 font-medium">
                    <Link href={`/leads/${l.id}`} className="text-indigo-700 hover:underline">
                      {l.company || <span className="italic text-zinc-400">ohne Firma</span>}
                    </Link>
                    {blocked && (
                      <span className="ml-1.5 text-xs font-normal text-amber-700" title={`Gesperrt bis ${fmtDate(l.blockedUntil!)}`}>
                        🔒 bis {fmtDate(l.blockedUntil!)}
                      </span>
                    )}
                    {l.city && <div className="text-xs font-normal text-zinc-400">{l.city}</div>}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      {l.colorType && (
                        <span className={cx("h-2.5 w-2.5 rounded-full", COLOR_DOTS[l.colorType])} title={`Farbtyp ${COLOR_LABELS[l.colorType]}`} />
                      )}
                      {personName(l) || "—"}
                    </span>
                    {l.position && <div className="text-xs text-zinc-400">{l.position}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5"><PhoneLink lead={l} /></td>
                  <td className="px-4 py-2.5"><StatusBadge status={l.status} /></td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                    {next ? (
                      <span
                        title={next.title}
                        className={cx(overdue ? "font-semibold text-red-600" : today ? "font-semibold text-amber-600" : "text-zinc-600")}
                      >
                        {overdue ? "⚠ " : ""}
                        {fmtDue(next.dueDate)}
                      </span>
                    ) : (
                      <span className="text-zinc-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600">{l.owner?.name ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-zinc-500">{l.lastContactAt ? fmtDate(l.lastContactAt) : "nie"}</td>
                </tr>
              );
            })}
            {leads.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-500">
                  Keine Leads gefunden. <Link href="/leads/new" className="text-indigo-600 hover:underline">Lead anlegen</Link> oder{" "}
                  <Link href="/import" className="text-indigo-600 hover:underline">CSV importieren</Link>.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-zinc-500">Seite {page} von {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className={btn.secondary} href={qs({ page: String(page - 1) })}>← Zurück</Link>}
            {page < pages && <Link className={btn.secondary} href={qs({ page: String(page + 1) })}>Weiter →</Link>}
          </div>
        </div>
      )}
    </>
  );
}
