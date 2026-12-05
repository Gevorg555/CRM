import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { Card, PageHeader, btn, cx } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { berlinStartOfDay, berlinYmd } from "@/lib/format";
import { FUNNEL, QUOTES, STAT_GROUPS, STAT_KEYS, type Stats, emptyStats, pct, statsByDay, sumStats } from "@/lib/stats";

export const dynamic = "force-dynamic";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ m?: string; u?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const todayYmd = berlinYmd(new Date());
  const ym = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : todayYmd.slice(0, 7);
  const [year, month] = ym.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = berlinStartOfDay(`${ym}-01`);
  const end = berlinStartOfDay(`${shiftMonth(ym, 1)}-01`);

  const users = await prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  const userId = users.some((u) => u.id === sp.u) ? sp.u : undefined;
  const inRange = { gte: start, lt: end };

  const [calls, appts] = await Promise.all([
    prisma.activity.findMany({
      where: { type: "KONTAKTIERT", createdAt: inRange, ...(userId && { userId }) },
      select: { createdAt: true, reach: true, outcome: true },
    }),
    prisma.appointment.findMany({
      where: {
        OR: [{ createdAt: inRange }, { scheduledAt: inRange }] satisfies Prisma.AppointmentWhereInput[],
        ...(userId && { bookedById: userId }),
      },
      select: { type: true, createdAt: true, scheduledAt: true, result: true, next: true },
    }),
  ]);

  const byDay = statsByDay(calls, appts);
  const rows = Array.from({ length: daysInMonth }, (_, i) => {
    const ymd = `${ym}-${String(i + 1).padStart(2, "0")}`;
    return { ymd, weekday: new Date(`${ymd}T12:00:00Z`).getUTCDay(), s: byDay.get(ymd) ?? emptyStats() };
  });
  const total = sumStats(rows.map((r) => r.s));
  const workDays = rows.filter((r) => r.s.brutto > 0).length;
  const avg = (k: keyof Stats) => (workDays ? (total[k] / workDays).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : "–");

  const link = (patch: { m?: string; u?: string | null }) => {
    const p = new URLSearchParams();
    const m = patch.m ?? ym;
    const u = patch.u === null ? undefined : (patch.u ?? userId);
    if (m !== todayYmd.slice(0, 7)) p.set("m", m);
    if (u) p.set("u", u);
    const q = p.toString();
    return `/auswertung${q ? `?${q}` : ""}`;
  };
  const funnelMax = Math.max(1, total.brutto);

  return (
    <>
      <PageHeader
        title="Auswertung"
        subtitle="Wie das Tracking-Sheet – zählt sich automatisch aus den Einträgen im CRM"
        actions={
          <div className="flex items-center gap-1">
            <Link href={link({ m: shiftMonth(ym, -1) })} className={btn.secondary}>‹</Link>
            <span className="w-36 text-center text-sm font-medium">{MONTHS[month - 1]} {year}</span>
            <Link href={link({ m: shiftMonth(ym, 1) })} className={btn.secondary}>›</Link>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5 text-sm">
        {[{ id: null, name: "Team gesamt" }, ...users].map((u) => (
          <Link
            key={u.id ?? "all"}
            href={link({ u: u.id })}
            className={cx(
              "rounded-full border px-3 py-1",
              (userId ?? null) === u.id ? "border-indigo-600 bg-indigo-600 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50",
            )}
          >
            {u.name}
          </Link>
        ))}
        <span className="ml-auto self-center text-xs text-zinc-400">
          Anrufe zählen für den Anrufer, Termine (inkl. No-Show) für den, der sie gelegt hat
        </span>
      </div>

      {/* Kennzahlen-Kacheln */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ["Brutto Anwahlen", total.brutto, `Ø ${avg("brutto")} pro Arbeitstag`],
            ["Entscheider erreicht", total.entscheider, `${pct(total.entscheider, total.erreicht)} der Erreichten`],
            ["QC vereinbart", total.qcVereinbart, `${pct(total.qcVereinbart, total.entscheider)} der Entscheider`],
            ["Closing", total.closing, `${pct(total.closing, total.scGefuehrt)} der geführten SC`],
          ] as const
        ).map(([label, value, hint]) => (
          <div key={label} className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
            <div className="text-xs text-zinc-400">{hint}</div>
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card title="Quoten">
          <div className="space-y-4">
            {QUOTES.map((q) => (
              <div key={q.title}>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">{q.title}</div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-zinc-100">
                    {q.rows.map(([label, a, b]) => (
                      <tr key={label}>
                        <td className="py-1 text-zinc-600">{label}</td>
                        <td className="py-1 text-right text-xs text-zinc-400 tabular-nums">
                          {total[a]} / {total[b]}
                        </td>
                        <td className="w-20 py-1 text-right font-medium tabular-nums">{pct(total[a], total[b])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Sales Funnel">
          <div className="space-y-2">
            {FUNNEL.map(([label, k]) => (
              <div key={k} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-2 text-sm">
                <span className="text-zinc-600">{label}</span>
                <div className="h-4 rounded bg-zinc-100">
                  <div
                    className={cx("h-4 rounded", k === "closing" ? "bg-emerald-500" : "bg-indigo-500")}
                    style={{ width: `${total[k] ? Math.max(1.5, (total[k] / funnelMax) * 100) : 0}%` }}
                  />
                </div>
                <span className="text-right font-medium tabular-nums">{total[k]}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Tageswerte">
        <div className="-m-4 overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                <th />
                {STAT_GROUPS.map((g) => (
                  <th key={g.title} colSpan={g.cols.length} className="border-l border-zinc-200 px-2 py-1.5 text-center font-semibold uppercase tracking-wide">
                    {g.title}
                  </th>
                ))}
              </tr>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                <th className="sticky left-0 bg-zinc-50 px-3 py-2 text-left font-medium">Datum</th>
                {STAT_GROUPS.map((g) =>
                  g.cols.map(([k, label], i) => (
                    <th key={k} className={cx("px-2 py-2 text-right align-bottom font-medium", i === 0 && "border-l border-zinc-200")}>
                      {label}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r) => {
                const weekend = r.weekday === 0 || r.weekday === 6;
                return (
                  <tr key={r.ymd} className={cx(weekend && "bg-zinc-50/70 text-zinc-400", r.ymd === todayYmd && "bg-indigo-50/60")}>
                    <td className="sticky left-0 whitespace-nowrap bg-inherit px-3 py-1.5">
                      {WEEKDAYS[r.weekday]} {r.ymd.slice(8)}.{r.ymd.slice(5, 7)}.
                    </td>
                    {STAT_KEYS.map((k, i) => (
                      <td key={k} className={cx("px-2 py-1.5 text-right", STAT_GROUPS.some((g) => g.cols[0][0] === k) && i > 0 && "border-l border-zinc-100")}>
                        {r.s[k] || ""}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-zinc-200 font-semibold">
              <tr className="bg-zinc-50">
                <td className="sticky left-0 bg-zinc-50 px-3 py-2">Summe</td>
                {STAT_KEYS.map((k) => (
                  <td key={k} className="px-2 py-2 text-right">{total[k]}</td>
                ))}
              </tr>
              <tr className="bg-zinc-50 font-normal text-zinc-600">
                <td className="sticky left-0 whitespace-nowrap bg-zinc-50 px-3 py-2">Ø pro Arbeitstag</td>
                {STAT_KEYS.map((k) => (
                  <td key={k} className="px-2 py-2 text-right">{avg(k)}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-6 text-xs text-zinc-400">
          Arbeitstage = Tage mit mindestens einer Anwahl ({workDays}). Wochenenden sind grau, heute ist hervorgehoben.
        </p>
      </Card>
    </>
  );
}
